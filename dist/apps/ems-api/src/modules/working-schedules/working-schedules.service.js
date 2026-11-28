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
exports.WorkingScheduleService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const working_schedule_entity_1 = require("./entities/working-schedule.entity");
const db_error_util_1 = require("../../common/db-error.util");
const bangkok_time_util_1 = require("../../common/bangkok-time.util");
let WorkingScheduleService = class WorkingScheduleService {
    constructor(repository) {
        this.repository = repository;
    }
    findAll(employeeId) {
        return this.repository.find({
            where: employeeId ? { employeeId } : {},
            order: { effectiveDate: 'DESC' },
        });
    }
    findOne(id) {
        return this.repository.findOne({ where: { id } });
    }
    // "Current" as of a given date = the row with the latest effective_date
    // <= that date (defaults to today) -- same resolution as compensation.
    // [Fix check-in/check-out audit findings] Default was UTC-today
    // (`new Date().toISOString().slice(0, 10)`), inconsistent with this
    // codebase's own Bangkok-day convention used everywhere else a "today"
    // is computed (toBangkokDateKey) -- confirmed live every real call site
    // in the actual check-in/out/OT flow already passes an explicit
    // Bangkok-derived date and never relied on this default; it was only
    // reachable through this service's own `GET /working-schedules/current`
    // when its `asOfDate` query param is omitted.
    findAsOf(employeeId, asOfDate = (0, bangkok_time_util_1.toBangkokDateKey)(new Date())) {
        return this.repository.findOne({
            where: { employeeId, effectiveDate: (0, typeorm_2.LessThanOrEqual)(asOfDate) },
            order: { effectiveDate: 'DESC' },
        });
    }
    async create(dto) {
        const entity = this.repository.create({
            employeeId: dto.employeeId,
            workingDaysPerWeek: dto.workingDaysPerWeek,
            hoursPerDay: dto.hoursPerDay.toString(),
            startTime: dto.startTime ?? null,
            endTime: dto.endTime ?? null,
            effectiveDate: dto.effectiveDate,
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
exports.WorkingScheduleService = WorkingScheduleService;
exports.WorkingScheduleService = WorkingScheduleService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(working_schedule_entity_1.WorkingSchedule)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], WorkingScheduleService);
