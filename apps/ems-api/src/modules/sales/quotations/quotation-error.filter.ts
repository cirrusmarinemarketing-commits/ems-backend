import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';
import type { Response } from 'express';
import { QueryFailedError } from 'typeorm';

// Phase 3: scoped to the quotations controller only (`@UseFilters` there,
// not `app.useGlobalFilters`) -- confirmed from App.tsx's own
// saveQuotation()/updateStatus() that the real frontend's error handlers
// read ONLY `body.error`; NestJS's default validation-error shape puts the
// real detail in `message` and a generic "Bad Request" in `error`, which
// the frontend would show verbatim once repointed. This rewrites `error`
// into something readable while leaving `statusCode`/`message` exactly as
// Nest produced them -- and leaves already-hand-thrown `{error: "..."}`
// bodies (this module's own `customerName is required` /
// `valid clientId is required` / `Invalid quotation status` / `Quotation
// not found` exceptions) completely untouched, since they're already
// readable and have no `message` key to rewrite from.
//
// Being controller-scoped means this filter takes precedence over the
// GLOBAL PostgresExceptionFilter for anything thrown inside this
// controller's handlers -- including a malformed id, which never reaches
// an HttpException on its own (it's a raw TypeORM QueryFailedError). So
// this filter also catches QueryFailedError and reproduces
// PostgresExceptionFilter's own 22P02 -> 400 "Invalid id format" logic
// exactly, just with the same error-readability pass applied on top; any
// other QueryFailedError still falls through to the same generic 500 the
// global filter would have produced.
@Catch(HttpException, QueryFailedError)
export class QuotationErrorFilter implements ExceptionFilter {
  catch(exception: HttpException | QueryFailedError, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof QueryFailedError) {
      const code = (exception as unknown as { code?: string }).code;
      if (code === '22P02') {
        response.status(400).json({ statusCode: 400, message: 'Invalid id format', error: 'Invalid id format' });
        return;
      }
      response.status(500).json({ statusCode: 500, message: 'Internal server error' });
      return;
    }

    const status = exception.getStatus();
    const body = exception.getResponse();

    if (typeof body === 'object' && body !== null && 'message' in body) {
      const rawMessage = (body as { message: unknown }).message;
      const readable = Array.isArray(rawMessage) ? rawMessage.join('; ') : String(rawMessage);
      response.status(status).json({ ...body, error: readable });
      return;
    }

    response.status(status).json(body);
  }
}
