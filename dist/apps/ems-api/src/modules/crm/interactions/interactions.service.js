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
exports.InteractionService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const interaction_entity_1 = require("./entities/interaction.entity");
const db_error_util_1 = require("../../../common/db-error.util");
// No app-layer logic recomputes crm.clients.last_contact_date/
// next_follow_up_date -- crm.interactions_after_change (AFTER INSERT OR
// UPDATE OR DELETE trigger) does that on every write here, by full
// recomputation from crm.interactions, per DATABASE_V3.md §10/§29. This
// service only ever writes to crm.interactions itself.
let InteractionService = class InteractionService {
    constructor(interactionRepository) {
        this.interactionRepository = interactionRepository;
    }
    findAll() {
        return this.interactionRepository.find({ order: { occurredOn: 'DESC' } });
    }
    findOne(id) {
        return this.interactionRepository.findOne({ where: { id } });
    }
    async create(dto) {
        try {
            const entity = this.interactionRepository.create(dto);
            return await this.interactionRepository.save(entity);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
    async update(id, dto) {
        try {
            await this.interactionRepository.update({ id }, dto);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.findOne(id);
    }
    async remove(id) {
        try {
            await this.interactionRepository.delete({ id });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
};
exports.InteractionService = InteractionService;
exports.InteractionService = InteractionService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(interaction_entity_1.Interaction)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], InteractionService);
