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
exports.ExpenseClaimService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const expense_claim_entity_1 = require("./entities/expense-claim.entity");
const attach_user_name_util_1 = require("../../common/attach-user-name.util");
let ExpenseClaimService = class ExpenseClaimService {
    constructor(expenseClaimRepository) {
        this.expenseClaimRepository = expenseClaimRepository;
    }
    attachNames(rows) {
        return (0, attach_user_name_util_1.attachUserNames)(this.expenseClaimRepository.manager, rows, (r) => r.submitterId, (r, name) => (r.submitterName = name));
    }
    async findAll() {
        const rows = await this.expenseClaimRepository.find({ order: { createdAt: 'DESC' } });
        return this.attachNames(rows);
    }
    async findOne(id) {
        const row = await this.expenseClaimRepository.findOne({ where: { id } });
        if (!row)
            return null;
        const [withName] = await this.attachNames([row]);
        return withName;
    }
};
exports.ExpenseClaimService = ExpenseClaimService;
exports.ExpenseClaimService = ExpenseClaimService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(expense_claim_entity_1.ExpenseClaim)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], ExpenseClaimService);
