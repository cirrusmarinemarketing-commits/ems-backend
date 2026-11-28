import { IsEnum, IsNumber, IsOptional, IsString } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';
import { PayrollComponentType } from '../../payroll-components/dto/create-payroll-component.dto';

export class CreatePayrollLineItemDto {
  @IsUuidLike()
  payrollRecordId: string;

  @IsOptional()
  @IsUuidLike()
  componentId?: string;

  // Required even when componentId is given: the caller states what it
  // expects the component to be named/typed, and the service snapshots from
  // the catalog only to fill in what wasn't explicitly overridden -- same
  // "explicit value always wins" rule as job_parts' itemId snapshot.
  @IsString()
  componentCodeSnapshot: string;

  @IsString()
  componentNameSnapshot: string;

  @IsEnum(PayrollComponentType)
  componentType: PayrollComponentType;

  @IsNumber()
  amount: number;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsUuidLike()
  createdBy: string;
}
