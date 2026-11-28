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
exports.LeaveRequestService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const leave_request_entity_1 = require("./entities/leave-request.entity");
const db_error_util_1 = require("../../common/db-error.util");
const attach_user_name_util_1 = require("../../common/attach-user-name.util");
let LeaveRequestService = class LeaveRequestService {
    constructor(leaveRequestRepository) {
        this.leaveRequestRepository = leaveRequestRepository;
    }
    attachNames(rows) {
        return (0, attach_user_name_util_1.attachUserNames)(this.leaveRequestRepository.manager, rows, (r) => r.employeeId, (r, name) => (r.employeeName = name));
    }
    async findAll(query = {}) {
        const where = {};
        if (query.employeeId)
            where.employeeId = query.employeeId;
        if (query.status)
            where.status = query.status;
        const rows = await this.leaveRequestRepository.find({ where, order: { createdAt: 'DESC' } });
        return this.attachNames(rows);
    }
    async findOne(id) {
        const row = await this.leaveRequestRepository.findOne({ where: { id } });
        if (!row)
            return null;
        const [withName] = await this.attachNames([row]);
        return withName;
    }
    async getOrThrow(id) {
        const record = await this.findOne(id);
        if (!record)
            throw new common_1.NotFoundException(`LeaveRequest ${id} not found`);
        return record;
    }
    async create(dto) {
        const entity = this.leaveRequestRepository.create({
            employeeId: dto.employeeId,
            type: dto.type,
            startDate: dto.startDate,
            endDate: dto.endDate,
            days: dto.days.toString(),
            reason: dto.reason ?? null,
            status: 'pending',
            createdBy: dto.createdBy,
        });
        let saved;
        try {
            saved = await this.leaveRequestRepository.save(entity);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        const [withName] = await this.attachNames([saved]);
        return withName;
    }
    // The only place payrollTreatment is ever written -- by a reviewer, never
    // the requesting employee. chk_leave_requests_payroll_treatment_requires_approval
    // is the DB-level backstop; this is the intended, friendly path to it.
    async approve(id, dto) {
        const current = await this.getOrThrow(id);
        if (current.status !== 'pending') {
            throw new common_1.ConflictException(`LeaveRequest ${id} is ${current.status}; only pending requests can be approved`);
        }
        try {
            await this.leaveRequestRepository.update(id, {
                status: 'approved',
                payrollTreatment: dto.payrollTreatment,
                reviewedBy: dto.reviewedBy,
                reviewNote: dto.reviewNote ?? null,
            });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.getOrThrow(id);
    }
    async reject(id, dto) {
        const current = await this.getOrThrow(id);
        if (current.status !== 'pending') {
            throw new common_1.ConflictException(`LeaveRequest ${id} is ${current.status}; only pending requests can be rejected`);
        }
        try {
            await this.leaveRequestRepository.update(id, {
                status: 'rejected',
                reviewedBy: dto.reviewedBy,
                reviewNote: dto.reviewNote ?? null,
            });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.getOrThrow(id);
    }
    // Used by the payroll calculation engine -- every APPROVED leave request
    // whose date range overlaps the payroll period, regardless of which side
    // of the period boundary it starts/ends on (the engine clips to the
    // period itself).
    findApprovedOverlapping(employeeId, periodStart, periodEnd) {
        return this.leaveRequestRepository
            .createQueryBuilder('lr')
            .where('lr.employee_id = :employeeId', { employeeId })
            .andWhere('lr.status = :status', { status: 'approved' })
            .andWhere('lr.start_date <= :periodEnd AND lr.end_date >= :periodStart', { periodStart, periodEnd })
            .getMany();
    }
};
exports.LeaveRequestService = LeaveRequestService;
exports.LeaveRequestService = LeaveRequestService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(leave_request_entity_1.LeaveRequest)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], LeaveRequestService);
