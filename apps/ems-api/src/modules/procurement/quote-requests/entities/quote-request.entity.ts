import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to procurement.quote_requests (RFQs) in database/schema.sql. No
// subtotal/tax/total on the header -- an RFQ requests quotes, it doesn't
// carry a monetary commitment itself (that's procurement.supplier_quotes).
@Entity({ name: 'quote_requests', schema: 'procurement' })
export class QuoteRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'request_number', type: 'text' })
  requestNumber: string;

  @Column({ name: 'title', type: 'text' })
  title: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'deadline', type: 'date' })
  deadline: string;

  @Column({ name: 'status', type: 'varchar' })
  status: string;

  @Column({ name: 'currency', type: 'char', length: 3 })
  currency: string;

  @Column({ name: 'project_id', type: 'uuid', nullable: true })
  projectId: string | null;

  @Column({ name: 'awarded_supplier_id', type: 'uuid', nullable: true })
  awardedSupplierId: string | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
