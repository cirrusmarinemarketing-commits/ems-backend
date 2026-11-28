import { Type } from 'class-transformer';
import { IsArray, IsDateString, IsEnum, IsNumber, IsOptional, IsString, Min, ValidateNested } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';
import { PhotoDto } from './photo.dto';
import { WorkType } from './create-technician-report.dto';

export enum TechnicianReportStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  APPROVED = 'approved',
  INVOICED = 'invoiced',
}

// No DB trigger enforces a status transition order for this table (unlike
// operations.job_parts) -- status is a plain direct write here, same as
// sales.invoices.status elsewhere in this app.
//
// reportNumber is deliberately absent -- always mirrors this row's own id,
// set once at creation, never independently editable (see
// CreateTechnicianReportDto). technicianName is also absent: whenever
// technicianId is included in an update, TechnicianReportService re-derives
// it from hr.team_members, the same as on create -- never trusted as
// free-text here either. hoursWorked/overtimeHours are absent too: whenever
// startTime/endTime/technicianId change, the service recomputes both from
// scratch rather than accepting a client-supplied value. [v17] `date` (the
// report DOCUMENT's creation timestamp -- distinct from startTime/endTime)
// is also absent: "creation datetime remains immutable unless there is an
// explicit existing correction workflow" -- none exists, so it's immutable
// via this API entirely, the same as reportNumber.
//
// [Labor rate] laborRate DOES stay here (unlike CreateTechnicianReportDto,
// which no longer accepts it at all) -- this endpoint is reachable only by
// a caller holding technician_reports.update (Admin/HR), so an admin
// correcting the standard default rate on a specific report is exactly the
// "we will make it configurable later" hook the brief asked for. A
// Technician can never reach this endpoint regardless of what's in the
// body (see TechnicianReportController.update).
export class UpdateTechnicianReportDto {
  @IsOptional()
  @IsUuidLike()
  technicianId?: string;

  @IsOptional()
  @IsUuidLike()
  projectId?: string;

  @IsOptional()
  @IsUuidLike()
  workOrderId?: string;

  @IsOptional()
  @IsUuidLike()
  scheduledJobId?: string;

  @IsOptional()
  @IsUuidLike()
  workSessionId?: string;

  @IsOptional()
  @IsUuidLike()
  invoiceId?: string;

  @IsOptional()
  @IsString()
  externalInvoiceReference?: string;

  @IsOptional()
  @IsString()
  workDescription?: string;

  @IsOptional()
  @IsEnum(WorkType)
  workType?: WorkType;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsDateString()
  startTime?: string;

  @IsOptional()
  @IsDateString()
  endTime?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  laborRate?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PhotoDto)
  photos?: PhotoDto[];

  @IsOptional()
  @IsString()
  customerName?: string;

  @IsOptional()
  @IsEnum(TechnicianReportStatus)
  status?: TechnicianReportStatus;
}
