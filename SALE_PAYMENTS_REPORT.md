## 2026-12-25 12:01:20 (Asia/Bangkok, UTC+7)

# Inventory sales — Deposit / installment payments (max 5 rounds)

## Owner decisions used (asked in chat)
- receipt_no = sale invoice_no + 'D' + receipt sequence (no '-'), e.g. IJM2611004D1. The sequence counts every payment receipt issued for that sale and is never reused, so it is not always equal to the round number.
- Record / reverse permission: `requisitions.approve` (same as deliver). Listing: `requisitions.read`.
- "Pay immediately" sales are paid only after one payment is recorded (same flow as deposits).
- A reversed payment frees its round (it does not count toward 5).
- A sale without invoice_no cannot take payments (400).

## Changes (complete list)
1. NEW `apps/ems-api/src/database/migrations/1796220000000-SalePayments.ts` (not run on cirrus_db). Table `inventory.sale_payments`: id, sale_id, round_no (1..5), receipt_seq, receipt_no (unique), amount (>0), payment_method (cash | transfer | credit | credit_card), card_fee_amount, amount_received (= amount + card_fee_amount, CHECK), paid_at, reference, note, received_by, reverses_payment_id (unique), created_at. A CHECK makes a row either a payment (round + receipt) or a reversal (no round/receipt, non-blank note). Append-only trigger reuses `inventory.sale_records_reject_mutation()`. down() drops the table.
   - First written as 1796219000000; renamed to 1796220000000 because commit 01267204 added `1796219000000-QuotationGroupShippingMethod.ts` with the same timestamp.
2. NEW `apps/ems-api/src/modules/inventory/sales/dto/sale-payment.dto.ts`: RecordSalePaymentDto (amount number > 0 with max 2 decimals, paymentMethod, paidAt?, reference?, note?), ReverseSalePaymentDto (remark).
3. NEW `apps/ems-api/src/modules/inventory/sales/sale-payments.service.ts`:
   - `loadPaymentSummaries(db, saleIds)`: paidTotal = sum of amount of payments that are not reversals and not reversed; balanceDue = v_sale_totals.net_total − paidTotal; paymentCount; paymentStatus unpaid (paid 0) / paid (balance ≤ 0) / partially_paid.
   - `list(saleId)`: all rows (payments and reversals, oldest first) with receivedByName, isReversed, reversedByPaymentId + summary.
   - `record(...)`: in a transaction with the sale row locked (FOR UPDATE): sale must be approved (400) and have invoice_no (400); fully paid → 409; 5 active payments → 409; amount > balance → 400; the 5th active payment must equal the balance (400). round_no = lowest round not held by an active payment. card fee = 3% of amount (rounded to satang) for credit / credit_card, else 0. Returns { payment, summary }.
   - `reverse(...)`: remark required (400); payment must belong to the sale (404), must not be a reversal (400) or already reversed (409); inserts a reversal row copying amount, method and fee. Returns { reversal, summary }.
4. EDITED `apps/ems-api/src/modules/inventory/sales/sales.controller.ts`: imports; constructor gets SalePaymentsService; NEW `GET /inventory/sales/:id/payments`, `POST /inventory/sales/:id/payments`, `POST /inventory/sales/:id/payments/:paymentId/reverse` (ids through ParseUuidLikePipe).
5. EDITED `apps/ems-api/src/modules/inventory/sales/sales.module.ts`: SalePaymentsService provider.
6. EDITED `apps/ems-api/src/modules/inventory/sales/entities/sale.entity.ts`: non-column fields paymentStatus, paidTotal, balanceDue, paymentCount.
7. EDITED `apps/ems-api/src/modules/inventory/sales/sales.service.ts`: import; `attachInvoiceData()` sets those 4 fields, so GET /inventory/sales, GET /inventory/sales/:id and every action that returns findOne() include them.
8. NEW this report file. No commit; .env unchanged.

## Verified (run by me)
- `npx tsc --noEmit`: no errors. dto/v232-document-fields spec 6/6.
- `item-activation.service.spec.ts`: 1 pass / 1 fail — the same failure with my changes stashed (`this.dataSource.getRepository is not a function` in SalesService.findOne, a mock gap in that spec). Not caused by this change; not fixed.
- Scratch DB from schema_dump_70 (dropped afterwards); sale lines inserted with triggers disabled (test shortcut, net 10,000.00):
  - DTO: amount 0, 1.005 and unknown method rejected; remark required.
  - pending sale 400, sale without invoice_no 400, unknown sale 404, amount over balance 400.
  - The document's example: transfer 3000 → balance 7000; credit 4000 → fee 120.00, received 4120.00, balance 3000; cash 3000 → paid; another payment 409. Balance is against net 10,000.00 even though the sale's grand total with its own card fee is 10,300.00.
  - Reverse round 2 → balance 4000; double reverse 409; reversing a reversal 400; blank remark 400; next payment takes round 2 with receipt D4.
  - Round 5 must equal the remaining balance (500 rejected, 2000 accepted, credit_card fee 60.00).
  - List returns 7 rows with isReversed / reversedByPaymentId; findAll/findOne carry the 4 summary fields.
  - UPDATE/DELETE on sale_payments blocked; amount_received CHECK enforced.
  - Two simultaneous full payments: exactly one succeeds.
  - down() drops the table.

## Not verified
- HTTP routes through the real guards / global ValidationPipe.
- Migration on cirrus_db; real sales data.
- Frontend (stock-system) against these responses.

## Not changed (still open in the document)
- Deliver timing (deliver still allowed for any approved sale, unchanged).
- Final invoice figures (Deposit / Grand Total 0.00) are a PDF/frontend matter.
- Sale-level `cardFeeAmount` / `grandTotal` in v_sale_totals still add 3% when the sale's payment_method is credit / credit_card; payments use netTotal as the document asks.
