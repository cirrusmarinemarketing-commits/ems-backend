import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to sales.recurring_invoice_template_lines. total is GENERATED ALWAYS
// AS (quantity * unit_price) STORED; every write here re-fires
// sales.recurring_template_lines_after_change, keeping the parent
// template's subtotal correct.
@Entity({ name: 'recurring_invoice_template_lines', schema: 'sales' })
export class RecurringTemplateLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'template_id', type: 'uuid' })
  templateId: string;

  @Column({ name: 'item_id', type: 'uuid', nullable: true })
  itemId: string | null;

  @Column({ name: 'description', type: 'text' })
  description: string;

  @Column({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 })
  quantity: string;

  @Column({ name: 'unit_price', type: 'numeric', precision: 14, scale: 2 })
  unitPrice: string;

  @Column({ name: 'total', type: 'numeric', precision: 14, scale: 2 })
  total: string;

  @Column({ name: 'sort_order', type: 'int' })
  sortOrder: number;
}
