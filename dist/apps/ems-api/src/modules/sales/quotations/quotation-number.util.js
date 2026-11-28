"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateQuotationNumber = generateQuotationNumber;
const common_1 = require("@nestjs/common");
const COMPANY_PREFIX = {
    CM: 'QTM',
    CA: 'QTA',
    CS: 'QTS',
};
async function generateQuotationNumber(queryRunner, date, companyCode) {
    const prefixCode = COMPANY_PREFIX[companyCode.toUpperCase()];
    // EMS hardening (M2, claude_prompt.txt): was a plain `Error`, which isn't
    // an HttpException and isn't a QueryFailedError either (nothing has
    // queried the DB yet at this point) -- rethrowDbError's own catch-all
    // just rethrows it unchanged, so it reached NestJS as a raw, unhandled
    // 500. A BadRequestException is a clean, readable 400 instead, with no
    // numbering/advisory-lock change (this still runs before the lock below).
    if (!prefixCode) {
        const supported = Object.keys(COMPANY_PREFIX).join(', ');
        throw new common_1.BadRequestException(`Unsupported quotation company code: ${companyCode}. Supported codes: ${supported}.`);
    }
    // const [y, m, d] = date.split('-');
    // const prefix = `${prefixCode}${d}${m}${y}`;
    const [y, m, d] = date.split('-');
    const prefix = `${prefixCode}${y.slice(-2)}${m}${d}`;
    await queryRunner.query(`SELECT pg_advisory_xact_lock(hashtext('quotation_number'))`);
    const rows = await queryRunner.query(`SELECT number
     FROM sales.quotations
     WHERE number LIKE $1
     ORDER BY number DESC
     LIMIT 1`, [`${prefix}%`]);
    let seq = 1;
    if (rows[0]) {
        const n = parseInt(rows[0].number.slice(prefix.length), 10);
        if (!Number.isNaN(n))
            seq = n + 1;
    }
    return `${prefix}${String(seq).padStart(3, '0')}`;
}
