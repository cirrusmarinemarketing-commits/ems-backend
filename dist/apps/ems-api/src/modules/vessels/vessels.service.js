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
exports.VesselsService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const vessel_entity_1 = require("./entities/vessel.entity");
const db_error_util_1 = require("../../common/db-error.util");
// claude_prompt.txt ("Phase 1 of a new ship-repair project system"), Task 2:
// shaped on projects.service.ts -- same create/findAll/findOne/update/remove
// shape, same rethrowDbError usage.
let VesselsService = class VesselsService {
    constructor(vesselsRepository) {
        this.vesselsRepository = vesselsRepository;
    }
    findAll() {
        return this.vesselsRepository.find({ order: { createdAt: 'DESC' } });
    }
    findOne(id) {
        return this.vesselsRepository.findOne({ where: { id } });
    }
    // claude_prompt.txt ("Backend phase 2 of the ship-repair project
    // system"), Part 2: createdBy is now a separate, server-resolved
    // parameter -- CreateVesselDto no longer has a createdBy field at all.
    async create(dto, createdBy) {
        try {
            const entity = this.vesselsRepository.create({ ...dto, createdBy });
            return await this.vesselsRepository.save(entity);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
    async update(id, dto) {
        try {
            await this.vesselsRepository.update({ id }, dto);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.findOne(id);
    }
    // projects.projects.vessel_id is ON DELETE RESTRICT -- deleting a vessel
    // still referenced by a project fails at the database level and surfaces
    // as a clean 409 via rethrowDbError, not a 500.
    async remove(id) {
        try {
            await this.vesselsRepository.delete({ id });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
};
exports.VesselsService = VesselsService;
exports.VesselsService = VesselsService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(vessel_entity_1.Vessel)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], VesselsService);
