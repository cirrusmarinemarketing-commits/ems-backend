"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.QuoteRequestModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const quote_request_entity_1 = require("./entities/quote-request.entity");
const quote_requests_controller_1 = require("./quote-requests.controller");
const quote_requests_service_1 = require("./quote-requests.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
let QuoteRequestModule = class QuoteRequestModule {
};
exports.QuoteRequestModule = QuoteRequestModule;
exports.QuoteRequestModule = QuoteRequestModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([quote_request_entity_1.QuoteRequest, user_entity_1.User]), auth_module_1.AuthModule],
        controllers: [quote_requests_controller_1.QuoteRequestController],
        providers: [quote_requests_service_1.QuoteRequestService],
        exports: [quote_requests_service_1.QuoteRequestService],
    })
], QuoteRequestModule);
