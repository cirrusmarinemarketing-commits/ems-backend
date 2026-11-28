"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
require("reflect-metadata");
const core_1 = require("@nestjs/core");
const common_1 = require("@nestjs/common");
const app_module_1 = require("./app.module");
const postgres_exception_filter_1 = require("./common/filters/postgres-exception.filter");
const os_1 = require("os");
function lanAddresses() {
    const out = [];
    for (const list of Object.values((0, os_1.networkInterfaces)())) {
        for (const n of list ?? []) {
            if (n.family === 'IPv4' && !n.internal)
                out.push(n.address);
        }
    }
    return out;
}
async function bootstrap() {
    const app = await core_1.NestFactory.create(app_module_1.AppModule);
    // เปิดให้ทุก origin ชั่วคราว (ใช้ในเครือข่ายภายใน) ค่อยจำกัดทีหลัง
    app.enableCors({
        origin: true,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization'],
    });
    app.setGlobalPrefix('api/v1/ems');
    // claude_prompt.txt (v84 -- App Attendance Backend Implementation):
    // reuses the pipe's own default exceptionFactory (built from an
    // otherwise-default ValidationPipe, so `errorFormat`/`errorHttpStatusCode`/
    // `disableErrorMessages` stay at whatever this app's existing behavior
    // already relies on) to get the exact same flattened message array
    // `whitelist`/`forbidNonWhitelisted`/`transform` already produce today --
    // then re-wraps only `message` (not the whole response object, which
    // HttpException.createBody() would otherwise return verbatim and silently
    // drop errorCode from) in a fresh BadRequestException carrying the new
    // stable error code, so every existing validation-error message/shape is
    // unchanged except for the one added field.
    const defaultValidationExceptionFactory = new common_1.ValidationPipe().createExceptionFactory();
    app.useGlobalPipes(new common_1.ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        exceptionFactory: async (errors) => {
            const defaultException = (await defaultValidationExceptionFactory(errors));
            const { message } = defaultException.getResponse();
            return new common_1.BadRequestException(message, { errorCode: 'VALIDATION_FAILED' });
        },
    }));
    app.useGlobalFilters(new postgres_exception_filter_1.PostgresExceptionFilter());
    const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
    await app.listen(port, '0.0.0.0');
    // claude_prompt.txt (EMS hardening): one `local:` line plus one
    // `network:` line per non-internal IPv4 address, not a single
    // comma-joined line -- so someone skimming the console can copy exactly
    // one usable URL per line.
    console.log(`local:   http://localhost:${port}/api/v1/ems`);
    for (const address of lanAddresses()) {
        console.log(`network: http://${address}:${port}/api/v1/ems`);
    }
}
bootstrap();
