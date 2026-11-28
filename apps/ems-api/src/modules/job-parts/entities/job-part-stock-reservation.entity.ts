import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to operations.job_part_stock_reservations (migration_job_part_stock_
// reservations_link.sql). A 1-to-many join: one job_parts row can back onto
// several inventory.stock_reservations rows at once, because inventory_
// sys's POST /stock-reservations auto-splits across lots via FIFO when one
// lot alone can't cover the requested quantity. stock_reservation_id is a
// SOFT reference (plain uuid, no FK) -- the referenced row lives in
// inventory.stock_reservations, owned and exclusively written by
// inventory_sys, not this service. Rows here are deleted once their
// reservation is successfully consumed/released (see job-parts.service.ts)
// -- this table tracks only currently-active links, not permanent history;
// the reservation's own lifecycle history lives in inventory_sys.
@Entity({ name: 'job_part_stock_reservations', schema: 'operations' })
export class JobPartStockReservation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'job_part_id', type: 'uuid' })
  jobPartId: string;

  @Column({ name: 'stock_reservation_id', type: 'uuid' })
  stockReservationId: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
