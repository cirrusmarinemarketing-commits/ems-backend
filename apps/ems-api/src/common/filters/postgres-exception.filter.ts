import { ArgumentsHost, BadRequestException, Catch, ExceptionFilter, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { QueryFailedError } from 'typeorm';

// Postgres 22P02 = invalid_text_representation -- raised when a malformed
// string (e.g. a non-UUID ":id" route param) is compared/cast against a
// uuid column. No controller in this app uses ParseUUIDPipe, so today this
// reaches `repository.findOne({ where: { id } })` with no pipe or try/catch
// in front of it (see common/db-error.util.ts, which only wraps write-path
// catch blocks, never the plain findOne() reads) and surfaces as a raw,
// unhandled 500. Catching it here, globally, turns every such request into
// a clean 400 without editing any controller or service.
const INVALID_TEXT_REPRESENTATION = '22P02';

@Catch(QueryFailedError)
export class PostgresExceptionFilter implements ExceptionFilter {
  // EMS hardening (M1, claude_prompt.txt): every non-22P02 QueryFailedError
  // used to be swallowed into the generic 500 below with zero server-side
  // trace -- confirmed in the health audit (finding M1). Logged here now,
  // via Nest's own Logger (so it goes through whatever transport/format the
  // app is already configured with). Deliberately logs only the error code,
  // message, and failing query TEXT -- never `exception.parameters` (the
  // query's bound values, which can carry tokens/passwords/PII) and never
  // any request header (so an Authorization bearer token can't leak this
  // way either).
  private readonly logger = new Logger(PostgresExceptionFilter.name);

  catch(exception: QueryFailedError, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const code = (exception as unknown as { code?: string }).code;

    if (code === INVALID_TEXT_REPRESENTATION) {
      const badRequest = new BadRequestException('Invalid id format');
      response.status(badRequest.getStatus()).json(badRequest.getResponse());
      return;
    }

    const query = (exception as unknown as { query?: string }).query;
    this.logger.error(
      `Unhandled QueryFailedError code=${code ?? 'unknown'} message=${exception.message} query=${query ?? '(not available)'}`,
      exception.stack,
    );

    // Not the case this filter exists for -- reproduce Nest's own default
    // unhandled-exception response exactly, so every other QueryFailedError
    // still 500s with the same status/body it always has, plus the new
    // stable errorCode (claude_prompt.txt, v84 -- App Attendance Backend
    // Implementation). This is the one HTTP 500 path this filter actually
    // catches -- any 500 raised elsewhere (outside a QueryFailedError this
    // filter is @Catch()-scoped to) does not go through this code and does
    // not carry this errorCode; that is a pre-existing scope limit of this
    // filter, not something this change extends.
    response.status(500).json({ statusCode: 500, message: 'Internal server error', errorCode: 'INTERNAL_SERVER_ERROR' });
  }
}
