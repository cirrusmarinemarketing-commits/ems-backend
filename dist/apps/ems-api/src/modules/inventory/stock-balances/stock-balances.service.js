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
exports.StockBalancesService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const request_expiry_service_1 = require("../request-expiry/request-expiry.service");
// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 4: "reading ... balances ... Call it before any
// operation whose result depends on it." Balance itself is always
// correct regardless (it's a live sum of the ledger, which expiry never
// touches) -- this is specifically so `reserved`/`available` reflect any
// stale reservation that should already have been released.
let StockBalancesService = class StockBalancesService {
    constructor(dataSource, requestExpiryService) {
        this.dataSource = dataSource;
        this.requestExpiryService = requestExpiryService;
    }
    async findAll() {
        await this.requestExpiryService.expireStaleRequests();
        return this.dataSource.query(`
      SELECT
        i.id AS "partId", i.description, i.stock_code AS "stockCode",
        COALESCE(b.balance, 0)::text AS balance,
        COALESCE(b.reserved, 0)::text AS reserved,
        COALESCE(b.available, 0)::text AS available
      FROM inventory.items i
      LEFT JOIN inventory.part_balances_available b ON b.part_id = i.id
      ORDER BY i.description
    `);
    }
    async findOne(partId) {
        await this.requestExpiryService.expireStaleRequests();
        const rows = await this.dataSource.query(`
      SELECT
        i.id AS "partId", i.description, i.stock_code AS "stockCode",
        COALESCE(b.balance, 0)::text AS balance,
        COALESCE(b.reserved, 0)::text AS reserved,
        COALESCE(b.available, 0)::text AS available
      FROM inventory.items i
      LEFT JOIN inventory.part_balances_available b ON b.part_id = i.id
      WHERE i.id = $1
      `, [partId]);
        if (rows.length === 0)
            throw new common_1.NotFoundException(`Part ${partId} not found`);
        const lots = await this.dataSource.query(`
      SELECT l.id AS "lotId", l.lot_no AS "lotNo", l.received_at AS "receivedAt", lb.balance::text AS balance
      FROM inventory.part_lot_balances lb
      JOIN inventory.lots l ON l.id = lb.lot_id
      WHERE lb.part_id = $1
      ORDER BY l.received_at ASC
      `, [partId]);
        return { ...rows[0], lots };
    }
};
exports.StockBalancesService = StockBalancesService;
exports.StockBalancesService = StockBalancesService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.DataSource,
        request_expiry_service_1.RequestExpiryService])
], StockBalancesService);
