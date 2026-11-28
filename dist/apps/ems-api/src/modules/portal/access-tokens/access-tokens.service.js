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
exports.ClientAccessTokenService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const client_access_token_entity_1 = require("./entities/client-access-token.entity");
const db_error_util_1 = require("../../../common/db-error.util");
let ClientAccessTokenService = class ClientAccessTokenService {
    constructor(tokenRepository) {
        this.tokenRepository = tokenRepository;
    }
    findAll() {
        return this.tokenRepository.find({ order: { createdAt: 'DESC' } });
    }
    findOne(id) {
        return this.tokenRepository.findOne({ where: { id } });
    }
    async create(dto) {
        try {
            const entity = this.tokenRepository.create(dto);
            return await this.tokenRepository.save(entity);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
    async update(id, dto) {
        try {
            await this.tokenRepository.update({ id }, dto);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.findOne(id);
    }
    // portal.client_feedback.access_token_id is ON DELETE CASCADE -- deleting
    // a token also deletes any feedback submitted through it.
    async remove(id) {
        try {
            await this.tokenRepository.delete({ id });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
};
exports.ClientAccessTokenService = ClientAccessTokenService;
exports.ClientAccessTokenService = ClientAccessTokenService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(client_access_token_entity_1.ClientAccessToken)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], ClientAccessTokenService);
