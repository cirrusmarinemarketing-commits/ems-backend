import { IsBoolean, IsEnum, IsIn, IsInt, IsOptional, Min } from 'class-validator';
import { LowStockAlertIntervalUnit } from '../entities/low-stock-alert-settings.entity';

// claude_prompt.txt ("v235"): no updatedBy field here -- every route on
// this controller already requires JwtAuthGuard, so `updatedBy` is
// derived from @CurrentUser() in the controller (same established
// pattern leave.controller.ts's own approve()/reject() already use for
// reviewedBy), not trusted from client input.
export class UpdateLowStockAlertSettingsDto {
  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  intervalValue?: number;

  @IsOptional()
  @IsEnum(LowStockAlertIntervalUnit)
  intervalUnit?: LowStockAlertIntervalUnit;

  // claude_prompt.txt ("v235-R4 -- Thailand Timezone Consistency Fix"):
  // the system timezone is permanently Asia/Bangkok and is not
  // user-configurable. Before this field existed on this DTO, the
  // global ValidationPipe's `forbidNonWhitelisted: true` (main.ts)
  // already rejected any `timezone` property in the request body
  // outright -- but with a generic "property timezone should not
  // exist" message that gave no indication *why*. Declaring the field
  // here, restricted to the one fixed value, turns that into an
  // explicit, unambiguous rejection for any other value, while still
  // accepting a same-value PATCH as a harmless no-op (the service layer
  // never writes this column -- see low-stock-alerts.service.ts's
  // updateSettings()). `@IsOptional()` is required here: every existing
  // PATCH /settings caller omits this field today, and without
  // `@IsOptional()` the field would become implicitly required,
  // breaking every one of them.
  @IsOptional()
  @IsIn(['Asia/Bangkok'], { message: 'timezone is fixed to Asia/Bangkok and cannot be changed' })
  timezone?: string;
}
