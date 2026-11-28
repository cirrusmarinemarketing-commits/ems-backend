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
exports.TrainingRecordService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const training_record_entity_1 = require("./entities/training-record.entity");
const attach_user_name_util_1 = require("../../common/attach-user-name.util");
let TrainingRecordService = class TrainingRecordService {
    constructor(trainingRecordRepository) {
        this.trainingRecordRepository = trainingRecordRepository;
    }
    attachNames(rows) {
        return (0, attach_user_name_util_1.attachUserNames)(this.trainingRecordRepository.manager, rows, (r) => r.trainerId, (r, name) => (r.trainerName = name));
    }
    async findAll() {
        const rows = await this.trainingRecordRepository.find({ order: { createdAt: 'DESC' } });
        return this.attachNames(rows);
    }
    async findOne(id) {
        const row = await this.trainingRecordRepository.findOne({ where: { id } });
        if (!row)
            return null;
        const [withName] = await this.attachNames([row]);
        return withName;
    }
};
exports.TrainingRecordService = TrainingRecordService;
exports.TrainingRecordService = TrainingRecordService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(training_record_entity_1.TrainingRecord)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], TrainingRecordService);
