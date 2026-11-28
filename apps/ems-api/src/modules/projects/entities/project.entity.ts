import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to projects.projects in database/schema.sql.
@Entity({ name: 'projects', schema: 'projects' })
export class Project {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar' })
  status: string;

  @Column({ type: 'varchar' })
  priority: string;

  @Column({ type: 'text' })
  color: string;

  @Column({ name: 'start_date', type: 'date', nullable: true })
  startDate: string | null;

  @Column({ name: 'due_date', type: 'date', nullable: true })
  dueDate: string | null;

  @Column({ type: 'numeric', precision: 14, scale: 2, nullable: true })
  budget: string | null;

  // [Priority-5 follow-up fix] schema.sql has a real client_id column here
  // (crm.clients FK, ON DELETE SET NULL) that this entity never mapped --
  // confirmed by diffing against database/schema.sql. Added so the API can
  // finally expose "which client is this project for."
  @Column({ name: 'client_id', type: 'uuid', nullable: true })
  clientId: string | null;

  // claude_prompt.txt ("Phase 1 of a new ship-repair project system"),
  // Task 1b: maps to the four new nullable columns on projects.projects
  // (1788542000000-ProjectVessels). All nullable -- existing rows are
  // unaffected (vesselId stays null until a project is explicitly linked
  // to a vessel).
  @Column({ name: 'vessel_id', type: 'uuid', nullable: true })
  vesselId: string | null;

  @Column({ name: 'berth_arrival_date', type: 'date', nullable: true })
  berthArrivalDate: string | null;

  @Column({ name: 'berth_departure_date', type: 'date', nullable: true })
  berthDepartureDate: string | null;

  @Column({ name: 'port_name', type: 'text', nullable: true })
  portName: string | null;

  // claude_prompt.txt ("Backend phase 2 of the ship-repair project
  // system"), Part 1 File A(a)/Part 2: moved here from Vessel -- a vessel
  // has many projects (visits), each with its own owner name.
  @Column({ name: 'owner_name', type: 'text', nullable: true })
  ownerName: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
