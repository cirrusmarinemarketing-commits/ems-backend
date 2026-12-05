import { Injectable, Logger } from '@nestjs/common';
import puppeteer from 'puppeteer';
import { DashboardMonthly } from '../dashboard/dashboard.service';

export type LowStockReportItem = DashboardMonthly['lowStockItems'][number];

export type LowStockReportAttachments = {
  pdf: Buffer;
  csv: Buffer;
  generatedAt: Date;
  itemCount: number;
};

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// claude_prompt.txt ("v235-R4 -- Thailand Timezone Consistency Fix"): the
// system timezone is permanently Asia/Bangkok, not user-configurable --
// the report's "Generated:" line must show Thailand local time, labeled
// unambiguously (both the numeric UTC+7 offset and the IANA zone name),
// not the previous `generatedAt.toISOString()` (always UTC, unlabeled).
// `Intl.DateTimeFormat` with an explicit `timeZone` is used rather than a
// manual +7h offset calculation or a new date-library dependency --
// Node's bundled full-ICU already supports arbitrary IANA zones
// (confirmed empirically before this change), and Asia/Bangkok has a
// fixed, DST-free +07:00 offset, so this is correct for every possible
// input instant, not just today's.
export function formatBangkokTimestamp(date: Date): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')} +07:00 (Asia/Bangkok)`;
}

// RFC 4180: a field is quoted (doubling any internal quote) whenever it
// contains a comma, a quote, or a newline. Numeric fields (available/
// reorderPoint) are already plain numeric strings (no appended unit),
// per claude_prompt.txt ("v235", "Numeric fields must remain numeric
// values without appended units") -- never quoted or reformatted here.
function csvField(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

// claude_prompt.txt ("v235", "PDF and CSV Attachments"): both generated
// from the SAME in-memory `items` array passed in by the caller --
// LowStockAlertsService queries inventory exactly once per run and hands
// the same snapshot to both generate*() methods below, so there is no
// possibility of the PDF and CSV disagreeing about what was low-stock at
// send time ("Do not query inventory separately for PDF and CSV").
//
// Puppeteer (already an existing dependency -- package.json, confirmed
// unused anywhere in this codebase before this task) is used for PDF
// generation instead of adding a new PDF library, per "Add only the
// dependencies required by v235."
@Injectable()
export class LowStockAlertReportService {
  private readonly logger = new Logger(LowStockAlertReportService.name);

  async generatePdf(items: LowStockReportItem[], generatedAt: Date): Promise<Buffer> {
    const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
    try {
      const page = await browser.newPage();
      await page.setContent(this.buildHtml(items, generatedAt), { waitUntil: 'load' });
      const pdf = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: { top: '20mm', bottom: '16mm', left: '14mm', right: '14mm' },
      });
      return Buffer.from(pdf);
    } finally {
      await browser.close();
    }
  }

  // UTF-8 BOM prepended so Excel (the common CSV consumer) correctly
  // detects the encoding and renders Thai text instead of mojibake --
  // Node's own Buffer.from(..., 'utf8') is already correct UTF-8; the BOM
  // is purely for the downstream reader's benefit.
  generateCsv(items: LowStockReportItem[]): Buffer {
    const header = ['Stock Code', 'Description', 'Available Stock', 'Reorder Point'].map(csvField).join(',');
    const rows = items.map((item) =>
      [csvField(item.stockCode), csvField(item.description), csvField(item.available), csvField(item.reorderPoint)].join(','),
    );
    const csv = [header, ...rows].join('\r\n');
    return Buffer.concat([Buffer.from('﻿', 'utf8'), Buffer.from(csv, 'utf8')]);
  }

  // claude_prompt.txt ("v235", "Do not send an email if either attachment
  // fails to generate"): the one entry point LowStockAlertsService calls
  // -- if either generator throws, the whole call rejects and the caller
  // never has a partial result to accidentally use.
  async generate(items: LowStockReportItem[]): Promise<LowStockReportAttachments> {
    const generatedAt = new Date();
    try {
      const [pdf, csv] = await Promise.all([this.generatePdf(items, generatedAt), Promise.resolve(this.generateCsv(items))]);
      return { pdf, csv, generatedAt, itemCount: items.length };
    } catch (error) {
      this.logger.error(`Low-stock report generation failed: ${(error as Error).message}`);
      throw error;
    }
  }

  private buildHtml(items: LowStockReportItem[], generatedAt: Date): string {
    const rows = items
      .map(
        (item) => `
        <tr>
          <td>${escapeHtml(item.stockCode)}</td>
          <td>${escapeHtml(item.description)}</td>
          <td class="num">${escapeHtml(item.available)}</td>
          <td class="num">${escapeHtml(item.reorderPoint)}</td>
        </tr>`,
      )
      .join('');

    return `
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <style>
            body { font-family: Arial, Helvetica, sans-serif; color: #1a1a1a; }
            h1 { font-size: 18px; margin-bottom: 4px; }
            .meta { font-size: 11px; color: #555; margin-bottom: 4px; }
            .total { font-size: 12px; margin-bottom: 12px; font-weight: bold; }
            table { width: 100%; border-collapse: collapse; font-size: 11px; }
            th, td { border: 1px solid #ccc; padding: 6px 8px; text-align: left; }
            th { background: #f0f0f0; }
            td.num, th.num { text-align: right; }
            tr { page-break-inside: avoid; }
          </style>
        </head>
        <body>
          <h1>Cirrus Marine — Low-Stock Report</h1>
          <div class="meta">Generated: ${escapeHtml(formatBangkokTimestamp(generatedAt))}</div>
          <div class="total">Total low-stock items: ${items.length}</div>
          <table>
            <thead>
              <tr>
                <th>Stock Code</th>
                <th>Description</th>
                <th class="num">Available Stock</th>
                <th class="num">Reorder Point</th>
              </tr>
            </thead>
            <tbody>
              ${rows || '<tr><td colspan="4">No low-stock items.</td></tr>'}
            </tbody>
          </table>
        </body>
      </html>
    `;
  }
}
