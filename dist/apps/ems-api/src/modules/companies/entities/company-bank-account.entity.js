"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CompanyBankAccount = void 0;
const typeorm_1 = require("typeorm");
// [Companies -> core migration, claude_prompt.txt] New table, already
// applied. Plain uuid companyId column, no relation decorator -- matching
// this codebase's existing convention for every other companyId column
// (inventory.items, sales.quotations, core.departments).
let CompanyBankAccount = class CompanyBankAccount {
};
exports.CompanyBankAccount = CompanyBankAccount;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], CompanyBankAccount.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'company_id', type: 'uuid' }),
    __metadata("design:type", String)
], CompanyBankAccount.prototype, "companyId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'bank_name', type: 'text' }),
    __metadata("design:type", String)
], CompanyBankAccount.prototype, "bankName", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'text', nullable: true }),
    __metadata("design:type", String)
], CompanyBankAccount.prototype, "branch", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'bank_address', type: 'text', nullable: true }),
    __metadata("design:type", String)
], CompanyBankAccount.prototype, "bankAddress", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'account_name', type: 'text', nullable: true }),
    __metadata("design:type", String)
], CompanyBankAccount.prototype, "accountName", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'account_no', type: 'text', nullable: true }),
    __metadata("design:type", String)
], CompanyBankAccount.prototype, "accountNo", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'text', nullable: true }),
    __metadata("design:type", String)
], CompanyBankAccount.prototype, "swift", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'account_type', type: 'text', nullable: true }),
    __metadata("design:type", String)
], CompanyBankAccount.prototype, "accountType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'is_default', type: 'boolean', default: false }),
    __metadata("design:type", Boolean)
], CompanyBankAccount.prototype, "isDefault", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'is_active', type: 'boolean', default: true }),
    __metadata("design:type", Boolean)
], CompanyBankAccount.prototype, "isActive", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], CompanyBankAccount.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], CompanyBankAccount.prototype, "updatedAt", void 0);
exports.CompanyBankAccount = CompanyBankAccount = __decorate([
    (0, typeorm_1.Entity)({ name: 'company_bank_accounts', schema: 'core' })
], CompanyBankAccount);
