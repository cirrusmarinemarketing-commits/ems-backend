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
exports.PaymentService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const payment_entity_1 = require("./entities/payment.entity");
const db_error_util_1 = require("../../../common/db-error.util");
// No update()/remove() -- sales.payments is append-only, enforced by
// trg_sales_payments_append_only (BEFORE UPDATE/DELETE, unconditionally
// rejects). A wrong entry is corrected with an offsetting POST, never
// edited -- see create-payment.dto.ts.
let PaymentService = class PaymentService {
    constructor(paymentRepository) {
        this.paymentRepository = paymentRepository;
    }
    findAll() {
        return this.paymentRepository.find({ order: { createdAt: 'DESC' } });
    }
    findOne(id) {
        return this.paymentRepository.findOne({ where: { id } });
    }
    // sales.sync_invoice_status_from_payments (AFTER INSERT) recomputes the
    // parent invoice's status from SUM(sales.payments.amount) once this
    // commits -- no application-side status write happens here.
    async create(dto) {
        try {
            const entity = this.paymentRepository.create({
                ...dto,
                amount: dto.amount.toString(),
            });
            return await this.paymentRepository.save(entity);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
};
exports.PaymentService = PaymentService;
exports.PaymentService = PaymentService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(payment_entity_1.Payment)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], PaymentService);
