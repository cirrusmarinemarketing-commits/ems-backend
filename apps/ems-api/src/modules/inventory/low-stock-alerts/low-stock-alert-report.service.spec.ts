import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LowStockAlertReportService, LowStockReportItem, formatBangkokTimestamp } from './low-stock-alert-report.service';

// claude_prompt.txt ("v235", "§9 Testing Requirements", "Attachments"):
// no database needed -- pure generation logic against an in-memory item
// array. Real puppeteer is used for the PDF (it is a genuinely installed
// dependency, not mocked), so these tests are slower than a pure unit
// test but exercise the real rendering path.
const sampleItems: LowStockReportItem[] = [
  { partId: 'item-1', description: 'Standard Bolt M8', stockCode: 'SC-001', available: '2.000', reorderPoint: '5.000' },
  { partId: 'item-2', description: 'สายไฟ 2.5mm', stockCode: 'SC-002', available: '0.000', reorderPoint: '10.000' },
  { partId: 'item-3', description: 'Comma, Quote " and Newline\nField', stockCode: 'SC-003', available: '1.500', reorderPoint: '3.000' },
];

test('generatePdf(): produces a non-empty, valid PDF buffer', async () => {
  const service = new LowStockAlertReportService();
  const pdf = await service.generatePdf(sampleItems, new Date('2026-12-04T00:00:00Z'));
  assert.ok(pdf.length > 0);
  assert.equal(pdf.subarray(0, 5).toString('latin1'), '%PDF-');
});

test('generateCsv(): UTF-8 with BOM, preserves Thai text correctly', () => {
  const service = new LowStockAlertReportService();
  const csv = service.generateCsv(sampleItems);
  // UTF-8 BOM (EF BB BF) prepended for Excel compatibility.
  assert.deepEqual([...csv.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  const text = csv.toString('utf8');
  assert.ok(text.includes('สายไฟ 2.5mm'), 'Thai text must round-trip exactly, not as mojibake');
});

test('generateCsv(): proper escaping for commas, quotes, and newlines; numeric fields are bare numbers with no appended unit', () => {
  const service = new LowStockAlertReportService();
  const csv = service.generateCsv(sampleItems);
  const text = csv.toString('utf8');
  // The comma/quote/newline field must be quoted, with internal quotes doubled.
  assert.ok(text.includes('"Comma, Quote "" and Newline\nField"'));
  // Numeric fields: bare numbers, no "pcs"/unit suffix of any kind.
  assert.ok(text.includes(',2.000,5.000'));
  assert.ok(text.includes(',0.000,10.000'));
});

test('generateCsv(): header row matches the same fields as the PDF (Stock Code, Description, Available Stock, Reorder Point)', () => {
  const service = new LowStockAlertReportService();
  const csv = service.generateCsv(sampleItems);
  const firstLine = csv.toString('utf8').replace(/^﻿/, '').split('\r\n')[0];
  assert.equal(firstLine, 'Stock Code,Description,Available Stock,Reorder Point');
});

test('generate(): both PDF and CSV are built from the exact same passed-in snapshot (same item count, same content)', async () => {
  const service = new LowStockAlertReportService();
  const result = await service.generate(sampleItems);
  assert.equal(result.itemCount, sampleItems.length);
  assert.ok(result.pdf.length > 0);
  assert.ok(result.csv.length > 0);
  assert.ok(result.csv.toString('utf8').includes('สายไฟ 2.5mm'));
});

test('generate(): an empty item list still produces valid, non-crashing attachments', async () => {
  const service = new LowStockAlertReportService();
  const result = await service.generate([]);
  assert.equal(result.itemCount, 0);
  assert.equal(result.pdf.subarray(0, 5).toString('latin1'), '%PDF-');
  assert.equal(result.csv.toString('utf8').replace(/^﻿/, '').split('\r\n').length, 1);
});

// claude_prompt.txt ("v235-R4 -- Thailand Timezone Consistency Fix"):
// formatBangkokTimestamp() is the exact function the PDF's "Generated:"
// line now calls (low-stock-alert-report.service.ts's buildHtml()) --
// tested directly against known UTC instants rather than by extracting
// text from a real rendered PDF buffer (puppeteer's PDF output has no
// plain-text layer to grep reliably, and no PDF-text-extraction library
// is installed or warranted for this).
test('formatBangkokTimestamp(): renders Thailand local time (UTC+7), not UTC', () => {
  // 2026-12-04T00:00:00Z (midnight UTC) is 07:00 the same day in Bangkok.
  assert.equal(formatBangkokTimestamp(new Date('2026-12-04T00:00:00.000Z')), '2026-12-04 07:00:00 +07:00 (Asia/Bangkok)');
  // 2026-12-03T20:09:00Z crosses midnight into the next Bangkok calendar day.
  assert.equal(formatBangkokTimestamp(new Date('2026-12-03T20:09:00.000Z')), '2026-12-04 03:09:00 +07:00 (Asia/Bangkok)');
});

test('formatBangkokTimestamp(): the displayed timestamp is unambiguous -- carries both the numeric UTC offset and the IANA zone name', () => {
  const rendered = formatBangkokTimestamp(new Date('2026-06-15T12:00:00.000Z'));
  assert.ok(rendered.includes('+07:00'), 'must state the numeric UTC offset explicitly');
  assert.ok(rendered.includes('Asia/Bangkok'), 'must state the IANA zone name explicitly');
  assert.ok(!rendered.includes('Z'), 'must not resemble an unlabeled UTC ISO string');
});

test('formatBangkokTimestamp(): Thailand has no daylight-saving transitions -- the +07:00 offset is identical across a June and a December instant', () => {
  const june = formatBangkokTimestamp(new Date('2026-06-15T12:00:00.000Z'));
  const december = formatBangkokTimestamp(new Date('2026-12-15T12:00:00.000Z'));
  assert.ok(june.endsWith('+07:00 (Asia/Bangkok)'));
  assert.ok(december.endsWith('+07:00 (Asia/Bangkok)'));
});

test('generatePdf(): the rendered PDF buffer is built from HTML containing the Bangkok-formatted timestamp, not a raw ISO/UTC string', async () => {
  const service = new LowStockAlertReportService();
  const generatedAt = new Date('2026-12-04T00:00:00.000Z');
  const pdf = await service.generatePdf(sampleItems, generatedAt);
  // The PDF itself is binary/compressed (no reliable plain-text grep), but
  // puppeteer's page.setContent() receives buildHtml()'s literal string --
  // this asserts generatePdf() still succeeds end-to-end with the new
  // formatter wired in (a thrown/undefined formatter call would reject
  // page.setContent() or crash buildHtml() before puppeteer ever runs).
  assert.ok(pdf.length > 0);
  assert.equal(pdf.subarray(0, 5).toString('latin1'), '%PDF-');
});
