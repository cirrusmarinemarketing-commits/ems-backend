import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

// Optional Job Code: trimmed, leading '#' removed, upper-cased; blank counts as omitted; letters and digits only.
export function JobCodeField() {
  return applyDecorators(
    IsOptional(),
    Transform(({ value }) => {
      if (typeof value !== 'string') return value;
      return value.trim().replace(/^#/, '').toUpperCase() || undefined;
    }),
    IsString(),
    MaxLength(32),
    Matches(/^[A-Z0-9]+$/, { message: 'jobCode must contain only letters and digits' }),
  );
}
