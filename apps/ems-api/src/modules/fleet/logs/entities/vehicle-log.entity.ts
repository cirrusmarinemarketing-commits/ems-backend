import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to fleet.vehicle_logs in database/schema.sql. Child table with an independent lifecycle (no created_by column).
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
@Entity({ name: 'vehicle_logs', schema: 'fleet' })
export class VehicleLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'vehicle_id', type: 'uuid' })
  vehicleId: string;

  @Column({ name: 'type', type: 'varchar' })
  type: string;

  @Column({ name: 'date', type: 'date' })
  date: string;

  @Column({ name: 'odometer', type: 'int' })
  odometer: number;

  @Column({ name: 'description', type: 'text' })
  description: string;

  @Column({ name: 'cost', type: 'numeric', precision: 14, scale: 2, nullable: true })
  cost: string | null;

  @Column({ name: 'litres', type: 'numeric', precision: 8, scale: 2, nullable: true })
  litres: string | null;

  @Column({ name: 'price_per_litre', type: 'numeric', precision: 8, scale: 2, nullable: true })
  pricePerLitre: string | null;

  @Column({ name: 'fuel_station', type: 'text', nullable: true })
  fuelStation: string | null;

  @Column({ name: 'destination', type: 'text', nullable: true })
  destination: string | null;

  @Column({ name: 'distance_km', type: 'numeric', precision: 8, scale: 2, nullable: true })
  distanceKm: string | null;

  @Column({ name: 'driver_id', type: 'uuid', nullable: true })
  driverId: string | null;

  @Column({ name: 'purpose', type: 'text', nullable: true })
  purpose: string | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
