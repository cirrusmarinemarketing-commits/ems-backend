import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// claude_prompt.txt ("Phase 1 — Work Order Job Classification Database
// Schema & Migration"): maps to operations.job_systems
// (1796207000000-WorkOrderJobClassification). Same column shape as the
// existing operations.work_types / WorkType entity (this schema's own
// precedent for a Master Table), plus `isActive`, which the task
// explicitly asks for here (work_types itself has no such column --
// a deliberate difference this task states, not an inconsistency with
// that precedent to "fix").
//
// Named `JobSystem` is deliberately AVOIDED here even though it would
// mirror the table name most literally -- work-orders/dto/
// create-work-order.dto.ts already exports an unrelated `JobSystem`
// TypeScript ENUM (the current, still-live `operations.job_system`
// DB enum's app-layer mirror). Naming this entity class the same would
// force an import collision the moment a later phase needs both in the
// same file (e.g. a service reading the legacy enum column while also
// joining this Master Table) -- `JobSystemMaster` avoids that
// collision now, deliberately, rather than deferring a rename to that
// later phase.
//
// claude_prompt.txt ("Complete Work Order Job Classification Migration
// -- Backend & Frontend"), section 2.1/2.2: the `JobSystem` enum and the
// `operations.work_types`/`WorkType` entity this comment warns about have
// both since been removed entirely -- the collision this class name was
// chosen to avoid can no longer happen. Kept as `JobSystemMaster` anyway
// rather than renamed back to `JobSystem` -- that would be a purely
// cosmetic rename, not required by this round's scope.
//
// Section 8 scope: entity only, this phase -- no controller/service/
// DTO/module (no Master CRUD API yet, and no NestJS module registration
// is needed for this entity to exist: TypeORM entities are discovered
// by data-source.ts's own `**/*.entity.{ts,js}` glob, not an explicit
// array).
@Entity({ name: 'job_systems', schema: 'operations' })
export class JobSystemMaster {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'int' })
  code: number;

  @Column({ type: 'text' })
  name: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
