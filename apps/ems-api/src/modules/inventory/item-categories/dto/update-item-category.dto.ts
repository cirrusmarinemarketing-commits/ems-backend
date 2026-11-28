import { IsOptional, IsString } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 3: description removed (column dropped in Round 1);
// abbreviation added.
export class UpdateItemCategoryDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsUuidLike()
  parentId?: string;

  @IsOptional()
  @IsString()
  abbreviation?: string;

  @IsOptional()
  @IsString()
  code?: string;
}
