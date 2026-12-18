import { IsIn, IsOptional } from 'class-validator';

// claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD & Work
// Order Integration"), Section 2: "Support filtering by active status
// where consistent with existing API conventions." No existing Master
// Data module in this codebase has an isActive query filter to follow
// (confirmed by inspection -- inventory/units' own findAll() has none),
// so this is a new, minimal convention: a plain string query param
// ('true'/'false'), parsed in the service rather than relying on a
// transform pipe, kept as a single shared DTO so job-systems and
// job-actions filter identically.
export class JobClassificationQueryDto {
  @IsOptional()
  @IsIn(['true', 'false'])
  isActive?: 'true' | 'false';
}
