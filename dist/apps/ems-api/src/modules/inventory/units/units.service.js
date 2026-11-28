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
exports.UnitService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const unit_entity_1 = require("./entities/unit.entity");
const db_error_util_1 = require("../../../common/db-error.util");
// [Merge step 6] Lifted from inventory_sys's own UnitsService --
// items.unit_id REFERENCES inventory.units(id) ON DELETE RESTRICT
// (confirmed live), so remove() genuinely can hit an FK-in-use violation --
// rethrowDbError turns that into a clean 409, same as create/update's own
// unique-name collision (idx_inventory_units_name).
let UnitService = class UnitService {
    constructor(repository) {
        this.repository = repository;
    }
    findAll() {
        return this.repository.find({ order: { name: 'ASC' } });
    }
    async findOne(id) {
        const unit = await this.repository.findOne({ where: { id } });
        if (!unit) {
            throw new common_1.NotFoundException(`Unit ${id} not found`);
        }
        return unit;
    }
    async create(dto) {
        const unit = this.repository.create(dto);
        try {
            return await this.repository.save(unit);
        }
        catch (error) {
            (0, db_error_util_1.rethrowDbError)(error);
        }
    }
    async update(id, dto) {
        const unit = await this.findOne(id);
        Object.assign(unit, dto);
        try {
            return await this.repository.save(unit);
        }
        catch (error) {
            (0, db_error_util_1.rethrowDbError)(error);
        }
    }
    async remove(id) {
        const unit = await this.findOne(id);
        try {
            await this.repository.remove(unit);
        }
        catch (error) {
            (0, db_error_util_1.rethrowDbError)(error);
        }
        return { message: 'Unit deleted successfully', id };
    }
};
exports.UnitService = UnitService;
exports.UnitService = UnitService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(unit_entity_1.Unit)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], UnitService);
