import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to sales.invoice_lines. total is GENERATED ALWAYS AS
// (quantity * unit_price) STORED; every write here re-fires
// sales.invoice_lines_after_change, keeping the parent invoice's subtotal
// (and, transitively, discount_amount/tax_amount/total) correct.
@Entity({ name: 'invoice_lines', schema: 'sales' })
export class InvoiceLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'invoice_id', type: 'uuid' })
  invoiceId: string;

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

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
