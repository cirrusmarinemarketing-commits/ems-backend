import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to operations.technician_reports in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
@Entity({ name: 'technician_reports', schema: 'operations' })
export class TechnicianReport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'report_number', type: 'text' })
  reportNumber: string;

  @Column({ name: 'date', type: 'timestamptz' })
  date: Date;

  // [One user column per person link, pass 2 -- PROGRESS_LOG.md v31]
  // technician_name was dropped from operations.technician_reports --
  // core.users.name is the only copy now. Not a @Column: never persisted,
  // only ever filled in by TechnicianReportService after a find, via
  // attachUserNames(). technicianId is nullable (an auto-generated
  // placeholder report can be created with no resolved technician), so this
  // can come back null in that case -- same as it would have been unset
  // before.
  technicianName: string | null;

  // [Include User Nickname in API Responses, claude_prompt.txt] Same
  // attachUserNames() call as technicianName above.
  technicianNickname: string | null;

  @Column({ name: 'technician_id', type: 'uuid', nullable: true })
  technicianId: string | null;

  @Column({ name: 'project_id', type: 'uuid', nullable: true })
  projectId: string | null;

  @Column({ name: 'work_order_id', type: 'uuid', nullable: true })
  workOrderId: string | null;

  @Column({ name: 'scheduled_job_id', type: 'uuid', nullable: true })
  scheduledJobId: string | null;

  // [§35] Optional traceability back to the Job Check-in/Check-out session
  // (hr.work_sessions) this report documents.
  @Column({ name: 'work_session_id', type: 'uuid', nullable: true })
  workSessionId: string | null;

  @Column({ name: 'invoice_id', type: 'uuid', nullable: true })
  invoiceId: string | null;

  @Column({ name: 'external_invoice_reference', type: 'text', nullable: true })
  externalInvoiceReference: string | null;

  @Column({ name: 'work_description', type: 'text' })
  workDescription: string;

  // [Office reports as Daily Task Reports] Nullable as of this task's own
  // migration -- an office/Daily Task row genuinely has no Work Type; a
  // field report always has one, set from its Work Order (unchanged).
  @Column({ name: 'work_type', type: 'varchar', nullable: true })
  workType: string | null;

  @Column({ name: 'location', type: 'text', nullable: true })
  location: string | null;

  @Column({ name: 'start_time', type: 'timestamptz' })
  startTime: Date;

  @Column({ name: 'end_time', type: 'timestamptz' })
  endTime: Date;

  // [Office reports as Daily Task Reports] Nullable as of this task's own
  // migration -- an office row has no billable hours concept at all
  // (startTime/endTime above still exist, for "when you worked today", but
  // nothing derives a billable duration from them for this kind).
  @Column({ name: 'hours_worked', type: 'numeric', precision: 6, scale: 2, nullable: true })
  hoursWorked: string | null;

  @Column({ name: 'overtime_hours', type: 'numeric', precision: 6, scale: 2, nullable: true })
  overtimeHours: string | null;

  @Column({ name: 'total_parts_cost', type: 'numeric', precision: 14, scale: 2 })
  totalPartsCost: string;

  @Column({ name: 'labor_rate', type: 'numeric', precision: 14, scale: 2, nullable: true })
  laborRate: string | null;

  // claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
  // Requirement 2 item 9: true when `laborRate` above was filled in from
  // DEFAULT_LABOR_RATE (technician-reports.service.ts) because the
  // technician had no core.employees.hourly_cost_rate configured at the
  // time this report was created, rather than from their own real rate.
  // Migration 1796203000000-TechnicianReportLaborRateFallbackFlag.
  @Column({ name: 'labor_rate_is_fallback', type: 'boolean' })
  laborRateIsFallback: boolean;

  @Column({ name: 'labor_cost', type: 'numeric', precision: 14, scale: 2, nullable: true })
  laborCost: string | null;

  @Column({ name: 'total_cost', type: 'numeric', precision: 14, scale: 2, nullable: true })
  totalCost: string | null;

  @Column({ name: 'total_customer_parts_price', type: 'numeric', precision: 14, scale: 2 })
  totalCustomerPartsPrice: string;

  @Column({ name: 'photos', type: 'jsonb' })
  photos: unknown;

  // [Technician report simplification] findings/recommendations/
  // customer_signature/notes columns still exist in the DB (deliberately
  // not dropped) but are no longer mapped here -- the app stops reading
  // them, not just writing them. customerName is untouched, still mapped.
  @Column({ name: 'customer_name', type: 'text', nullable: true })
  customerName: string | null;

  @Column({ name: 'status', type: 'varchar' })
  status: string;

  // [Office reports as Daily Task Reports] Set explicitly and exclusively
  // by TechnicianReportService -- 'field' by create()'s Work-Order branch
  // and createAutoGeneratedReportForSession(), 'office' by
  // createOfficeReport(). Never client-settable (absent from both
  // Create/UpdateTechnicianReportDto) and never changed after creation --
  // the one authoritative signal for which shape a row is; consumers
  // (frontend detail view, list page) read this instead of inferring the
  // kind from workOrderId/projectId nullability.
  @Column({ name: 'report_kind', type: 'varchar' })
  reportKind: 'field' | 'office';

  @Column({ name: 'journal_entry_id', type: 'uuid', nullable: true })
  journalEntryId: string | null;

  // [Attendance/technician-report flow redesign, Part 4] true only for a
  // placeholder report the daily auto-close job created because a
  // technician never checked out (see AutoCloseSessionsTask) -- never
  // settable from CreateTechnicianReportDto, so a real technician can never
  // fake this on their own submission. migration_attendance_and_auto_
  // report_groundwork.sql, DB column default false.
  @Column({ name: 'auto_generated', type: 'boolean' })
  autoGenerated: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
