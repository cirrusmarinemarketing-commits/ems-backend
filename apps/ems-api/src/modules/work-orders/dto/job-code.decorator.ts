import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

// Optional Job Code: trimmed, leading '#' removed, upper-cased; letters and digits only.
// A blank value counts as omitted (create: the DB trigger generates one), or, with
// { blankAsNull: true } (update), as an explicit NULL that clears the stored code.
export function JobCodeField(options: { blankAsNull?: boolean } = {}) {
  return applyDecorators(
    IsOptional(),
    Transform(({ value }) => {
      if (typeof value !== 'string') return value;
      return value.trim().replace(/^#/, '').toUpperCase() || (options.blankAsNull ? null : undefined);
    }),
    IsString(),
    MaxLength(32),
    Matches(/^[A-Z0-9]+$/, { message: 'jobCode must contain only letters and digits' }),
  );
}
