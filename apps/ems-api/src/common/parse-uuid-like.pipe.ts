import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { UUID_SHAPE } from './is-uuid-like';

// Rejects a non-uuid path id (e.g. "windows") before it reaches a uuid column query.
@Injectable()
export class ParseUuidLikePipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (typeof value !== 'string' || !UUID_SHAPE.test(value)) {
      throw new BadRequestException('Invalid id format');
    }
    return value;
  }
}
