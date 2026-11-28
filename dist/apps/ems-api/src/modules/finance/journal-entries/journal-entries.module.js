"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.JournalEntryModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const journal_entry_entity_1 = require("./entities/journal-entry.entity");
const journal_entries_controller_1 = require("./journal-entries.controller");
const journal_entries_service_1 = require("./journal-entries.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
let JournalEntryModule = class JournalEntryModule {
};
exports.JournalEntryModule = JournalEntryModule;
exports.JournalEntryModule = JournalEntryModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([journal_entry_entity_1.JournalEntry, user_entity_1.User]), auth_module_1.AuthModule],
        controllers: [journal_entries_controller_1.JournalEntryController],
        providers: [journal_entries_service_1.JournalEntryService],
        exports: [journal_entries_service_1.JournalEntryService],
    })
], JournalEntryModule);
