import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to fleet.vehicles in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
@Entity({ name: 'vehicles', schema: 'fleet' })
export class Vehicle {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'registration_number', type: 'text' })
  registrationNumber: string;

  @Column({ name: 'make', type: 'text' })
  make: string;

  @Column({ name: 'model', type: 'text' })
  model: string;

  @Column({ name: 'year', type: 'int' })
  year: number;

  @Column({ name: 'color', type: 'text', nullable: true })
  color: string | null;

  @Column({ name: 'vin', type: 'text', nullable: true })
  vin: string | null;

  @Column({ name: 'fuel_type', type: 'varchar' })
  fuelType: string;

  @Column({ name: 'status', type: 'varchar' })
  status: string;

  @Column({ name: 'assigned_driver_id', type: 'uuid', nullable: true })
  assignedDriverId: string | null;

  @Column({ name: 'odometer', type: 'int' })
  odometer: number;

  @Column({ name: 'purchase_date', type: 'date', nullable: true })
  purchaseDate: string | null;

  @Column({ name: 'purchase_cost', type: 'numeric', precision: 14, scale: 2, nullable: true })
  purchaseCost: string | null;

  @Column({ name: 'insurance_expiry', type: 'date', nullable: true })
  insuranceExpiry: string | null;

  @Column({ name: 'road_tax_expiry', type: 'date', nullable: true })
  roadTaxExpiry: string | null;

  @Column({ name: 'inspection_expiry', type: 'date', nullable: true })
  inspectionExpiry: string | null;

  @Column({ name: 'next_service_due', type: 'date', nullable: true })
  nextServiceDue: string | null;

  @Column({ name: 'next_service_odometer', type: 'int', nullable: true })
  nextServiceOdometer: number | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'image_url', type: 'text', nullable: true })
  imageUrl: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
