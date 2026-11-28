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
exports.StockReservationsService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const stock_reservation_entity_1 = require("./entities/stock-reservation.entity");
const request_expiry_service_1 = require("../request-expiry/request-expiry.service");
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: read-only -- see entities/stock-reservation.entity.ts
// for why there is no create/release/consume here any more.
//
// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 4: "reading reservations... Call it before any
// operation whose result depends on it."
let StockReservationsService = class StockReservationsService {
    constructor(repository, requestExpiryService) {
        this.repository = repository;
        this.requestExpiryService = requestExpiryService;
    }
    async findAll(partId, status) {
        await this.requestExpiryService.expireStaleRequests();
        const where = {};
        if (partId)
            where.partId = partId;
        if (status)
            where.status = status;
        return this.repository.find({ where, order: { createdAt: 'DESC' } });
    }
};
exports.StockReservationsService = StockReservationsService;
exports.StockReservationsService = StockReservationsService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(stock_reservation_entity_1.StockReservation)),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        request_expiry_service_1.RequestExpiryService])
], StockReservationsService);
