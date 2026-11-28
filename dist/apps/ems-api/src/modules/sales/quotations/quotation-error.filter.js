"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.QuotationErrorFilter = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("typeorm");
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
let QuotationErrorFilter = class QuotationErrorFilter {
    catch(exception, host) {
        const response = host.switchToHttp().getResponse();
        if (exception instanceof typeorm_1.QueryFailedError) {
            const code = exception.code;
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
            const rawMessage = body.message;
            const readable = Array.isArray(rawMessage) ? rawMessage.join('; ') : String(rawMessage);
            response.status(status).json({ ...body, error: readable });
            return;
        }
        response.status(status).json(body);
    }
};
exports.QuotationErrorFilter = QuotationErrorFilter;
exports.QuotationErrorFilter = QuotationErrorFilter = __decorate([
    (0, common_1.Catch)(common_1.HttpException, typeorm_1.QueryFailedError)
], QuotationErrorFilter);
