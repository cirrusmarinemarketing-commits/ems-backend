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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CompaniesService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const company_entity_1 = require("./entities/company.entity");
const company_bank_account_entity_1 = require("./entities/company-bank-account.entity");
let CompaniesService = class CompaniesService {
    constructor(companyRepository, bankAccountRepository) {
        this.companyRepository = companyRepository;
        this.bankAccountRepository = bankAccountRepository;
    }
    // [Companies -> core migration, claude_prompt.txt] "add read-only
    // endpoints GET /companies (list)" -- same activeOnly-filter convention
    // already used by GET /departments, for consistency.
    findAll(activeOnly = false) {
        return this.companyRepository.find({
            where: activeOnly ? { isActive: true } : {},
            order: { name: 'ASC' },
        });
    }
    async findOne(id) {
        const company = await this.companyRepository.findOne({ where: { id } });
        if (!company)
            return null;
        const bankAccounts = await this.bankAccountRepository.find({
            where: { companyId: id },
            order: { isDefault: 'DESC', createdAt: 'ASC' },
        });
        return { ...company, bankAccounts };
    }
};
exports.CompaniesService = CompaniesService;
exports.CompaniesService = CompaniesService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(company_entity_1.Company)),
    __param(1, (0, typeorm_1.InjectRepository)(company_bank_account_entity_1.CompanyBankAccount)),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.Repository])
], CompaniesService);
