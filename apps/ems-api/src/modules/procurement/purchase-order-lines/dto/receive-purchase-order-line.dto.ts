import { IsNumber, Min } from 'class-validator';

// The new CUMULATIVE total received quantity (not a delta) -- mirrors the
// column directly: "0 -> 4" then "4 -> 10" are two separate calls each
// carrying the new running total, exactly like the DB-level examples in
// DATABASE_V3.md §29/§12. procurement.guard_po_line_receiving computes the
// delta itself (NEW.quantity_received - OLD.quantity_received) and rejects
// anything that isn't a monotonic, non-over-receiving increase.
export class ReceivePurchaseOrderLineDto {
  @IsNumber()
  @Min(0)
  quantityReceived: number;
}
