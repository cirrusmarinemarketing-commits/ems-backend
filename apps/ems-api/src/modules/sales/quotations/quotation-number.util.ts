import { BadRequestException } from '@nestjs/common';
import { QueryRunner } from 'typeorm';

const COMPANY_PREFIX: Record<string, string> = {
  CM: 'QTM',
  CA: 'QTA',
  CS: 'QTS',
};

export async function generateQuotationNumber(
  queryRunner: QueryRunner,
  date: string,
  companyCode: string,
): Promise<string> {
  const prefixCode = COMPANY_PREFIX[companyCode.toUpperCase()];

  // EMS hardening (M2, claude_prompt.txt): was a plain `Error`, which isn't
  // an HttpException and isn't a QueryFailedError either (nothing has
  // queried the DB yet at this point) -- rethrowDbError's own catch-all
  // just rethrows it unchanged, so it reached NestJS as a raw, unhandled
  // 500. A BadRequestException is a clean, readable 400 instead, with no
  // numbering/advisory-lock change (this still runs before the lock below).
  if (!prefixCode) {
    const supported = Object.keys(COMPANY_PREFIX).join(', ');
    throw new BadRequestException(
      `Unsupported quotation company code: ${companyCode}. Supported codes: ${supported}.`,
    );
  }

  // const [y, m, d] = date.split('-');
  // const prefix = `${prefixCode}${d}${m}${y}`;
  const [y, m, d] = date.split('-');
  const prefix = `${prefixCode}${y.slice(-2)}${m}${d}`;

  await queryRunner.query(
    `SELECT pg_advisory_xact_lock(hashtext('quotation_number'))`,
  );

  const rows: { number: string }[] = await queryRunner.query(
    `SELECT number
     FROM sales.quotations
     WHERE number LIKE $1
     ORDER BY number DESC
     LIMIT 1`,
    [`${prefix}%`],
  );

  let seq = 1;

  if (rows[0]) {
    const n = parseInt(rows[0].number.slice(prefix.length), 10);
    if (!Number.isNaN(n)) seq = n + 1;
  }

  return `${prefix}${String(seq).padStart(3, '0')}`;
}

// Draft company change: swap only the company prefix (keep date + sequence); on a clash use the next free sequence for that date
export async function renumberForCompany(
  queryRunner: QueryRunner,
  currentNumber: string,
  companyCode: string | null | undefined,
  quotationId: string,
): Promise<string> {
  const oldPrefix = Object.values(COMPANY_PREFIX).find((p) => currentNumber.startsWith(p));
  const rest = oldPrefix ? currentNumber.slice(oldPrefix.length) : '';
  const newPrefix = COMPANY_PREFIX[String(companyCode ?? '').toUpperCase()];

  // Non-standard (legacy) numbers, unknown company codes and same-prefix saves keep the number as-is
  if (!oldPrefix || !/^\d{9,}$/.test(rest) || !newPrefix || newPrefix === oldPrefix) {
    return currentNumber;
  }

  await queryRunner.query(
    `SELECT pg_advisory_xact_lock(hashtext('quotation_number'))`,
  );

  const candidate = `${newPrefix}${rest}`;
  const taken: { id: string }[] = await queryRunner.query(
    `SELECT id FROM sales.quotations WHERE number = $1 AND id <> $2 LIMIT 1`,
    [candidate, quotationId],
  );
  if (!taken[0]) return candidate;

  const datePrefix = `${newPrefix}${rest.slice(0, 6)}`;
  const rows: { number: string }[] = await queryRunner.query(
    `SELECT number
     FROM sales.quotations
     WHERE number LIKE $1
     ORDER BY number DESC
     LIMIT 1`,
    [`${datePrefix}%`],
  );

  let seq = 1;
  if (rows[0]) {
    const n = parseInt(rows[0].number.slice(datePrefix.length), 10);
    if (!Number.isNaN(n)) seq = n + 1;
  }

  return `${datePrefix}${String(seq).padStart(3, '0')}`;
}
