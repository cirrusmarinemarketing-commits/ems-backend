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
exports.WorkTypesService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const work_type_entity_1 = require("./entities/work-type.entity");
const db_error_util_1 = require("../../common/db-error.util");
// claude_prompt.txt ("Backend phase 2 of the ship-repair project
// system"), Part 2, item 3. Shaped on inventory/units' UnitService --
// same lookup-table CRUD shape. operations.work_orders.work_type_id is
// ON DELETE RESTRICT, so remove() genuinely can hit an FK-in-use
// violation -- rethrowDbError turns that into a clean 409, same as
// create/update's own duplicate code/name collision (code and name are
// both UNIQUE).
let WorkTypesService = class WorkTypesService {
    constructor(repository) {
        this.repository = repository;
    }
    findAll() {
        return this.repository.find({ order: { code: 'ASC' } });
    }
    async findOne(id) {
        const workType = await this.repository.findOne({ where: { id } });
        if (!workType)
            throw new common_1.NotFoundException(`Work type ${id} not found`);
        return workType;
    }
    async create(dto) {
        const workType = this.repository.create(dto);
        try {
            return await this.repository.save(workType);
        }
        catch (error) {
            (0, db_error_util_1.rethrowDbError)(error);
        }
    }
    async update(id, dto) {
        const workType = await this.findOne(id);
        Object.assign(workType, dto);
        try {
            return await this.repository.save(workType);
        }
        catch (error) {
            (0, db_error_util_1.rethrowDbError)(error);
        }
    }
    async remove(id) {
        await this.findOne(id);
        try {
            await this.repository.delete({ id });
        }
        catch (error) {
            (0, db_error_util_1.rethrowDbError)(error);
        }
    }
};
exports.WorkTypesService = WorkTypesService;
exports.WorkTypesService = WorkTypesService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(work_type_entity_1.WorkType)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], WorkTypesService);
