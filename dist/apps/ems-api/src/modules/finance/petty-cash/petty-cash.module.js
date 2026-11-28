"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PettyCashEntryModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const petty_cash_entry_entity_1 = require("./entities/petty-cash-entry.entity");
const petty_cash_controller_1 = require("./petty-cash.controller");
const petty_cash_service_1 = require("./petty-cash.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
let PettyCashEntryModule = class PettyCashEntryModule {
};
exports.PettyCashEntryModule = PettyCashEntryModule;
exports.PettyCashEntryModule = PettyCashEntryModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([petty_cash_entry_entity_1.PettyCashEntry, user_entity_1.User]), auth_module_1.AuthModule],
        controllers: [petty_cash_controller_1.PettyCashEntryController],
        providers: [petty_cash_service_1.PettyCashEntryService],
        exports: [petty_cash_service_1.PettyCashEntryService],
    })
], PettyCashEntryModule);
