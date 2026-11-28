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
exports.WorkProgressService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const work_progress_update_entity_1 = require("./entities/work-progress-update.entity");
const db_error_util_1 = require("../../common/db-error.util");
const work_target_util_1 = require("../../common/work-target.util");
let WorkProgressService = class WorkProgressService {
    constructor(repository) {
        this.repository = repository;
    }
    findAll(query = {}) {
        const where = {};
        if (query.teamMemberId)
            where.teamMemberId = query.teamMemberId;
        if (query.projectId)
            where.projectId = query.projectId;
        if (query.workOrderId)
            where.workOrderId = query.workOrderId;
        if (query.scheduledJobId)
            where.scheduledJobId = query.scheduledJobId;
        if (query.taskId)
            where.taskId = query.taskId;
        return this.repository.find({ where, order: { occurredAt: 'DESC' } });
    }
    findOne(id) {
        return this.repository.findOne({ where: { id } });
    }
    async create(dto) {
        (0, work_target_util_1.assertAtMostOneWorkTarget)(dto);
        const entity = this.repository.create({
            teamMemberId: dto.teamMemberId,
            projectId: dto.projectId ?? null,
            workOrderId: dto.workOrderId ?? null,
            scheduledJobId: dto.scheduledJobId ?? null,
            taskId: dto.taskId ?? null,
            progressPercent: dto.progressPercent ?? null,
            status: dto.status ?? null,
            notes: dto.notes ?? null,
            createdBy: dto.createdBy,
        });
        try {
            return await this.repository.save(entity);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
};
exports.WorkProgressService = WorkProgressService;
exports.WorkProgressService = WorkProgressService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(work_progress_update_entity_1.WorkProgressUpdate)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], WorkProgressService);
