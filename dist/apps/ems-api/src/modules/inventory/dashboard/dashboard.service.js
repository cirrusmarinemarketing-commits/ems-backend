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
exports.DashboardService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const request_expiry_service_1 = require("../request-expiry/request-expiry.service");
let DashboardService = class DashboardService {
    constructor(dataSource, requestExpiryService) {
        this.dataSource = dataSource;
        this.requestExpiryService = requestExpiryService;
    }
    async getMonthly(month) {
        await this.requestExpiryService.expireStaleRequests();
        const targetMonth = month ?? new Date().toISOString().slice(0, 7);
        const salesByCustomerRows = await this.dataSource.query(`
      SELECT s.customer_name AS "customerName", COALESCE(SUM(sl.line_total), 0)::text AS total
      FROM inventory.sales s
      JOIN inventory.sale_lines sl ON sl.sale_id = s.id
      WHERE s.status = 'approved' AND to_char(s.reviewed_at, 'YYYY-MM') = $1
      GROUP BY s.customer_name
      ORDER BY s.customer_name
      `, [targetMonth]);
        const totalSales = salesByCustomerRows
            .reduce((sum, row) => sum + Number(row.total), 0)
            .toFixed(2);
        // claude_prompt.txt ("Round 7"), Task 7: "Do the same for the
        // requester label in the dashboard" -- requestedByName joined
        // read-only from core.users, alongside the existing raw requestedBy
        // id (not replacing it).
        const requisitionsByRequester = await this.dataSource.query(`
      SELECT r.requested_by AS "requestedBy", u.name AS "requestedByName",
        COUNT(DISTINCT r.id)::text AS count,
        COALESCE(SUM(rl.quantity * rl.unit_price_snapshot), 0)::text AS value
      FROM inventory.requisitions r
      JOIN inventory.requisition_lines rl ON rl.requisition_id = r.id
      LEFT JOIN core.users u ON u.id = r.requested_by
      WHERE r.status = 'approved' AND to_char(r.reviewed_at, 'YYYY-MM') = $1
      GROUP BY r.requested_by, u.name
      ORDER BY r.requested_by
      `, [targetMonth]);
        const itemsIssuedNotReturned = await this.dataSource.query(`
      SELECT
        rl.id AS "requisitionLineId", rl.part_id AS "partId", i.description,
        rl.quantity::text AS "issuedQuantity",
        COALESCE(ret_sum.returned, 0)::text AS "returnedQuantity",
        (rl.quantity - COALESCE(ret_sum.returned, 0))::text AS "outstandingQuantity"
      FROM inventory.requisition_lines rl
      JOIN inventory.requisitions r ON r.id = rl.requisition_id AND r.status = 'approved'
      JOIN inventory.items i ON i.id = rl.part_id AND i.return_policy <> 'none'
      LEFT JOIN (
        SELECT rtl.requisition_line_id, SUM(rtl.quantity) AS returned
        FROM inventory.return_lines rtl
        JOIN inventory.returns rt ON rt.id = rtl.return_id AND rt.status = 'approved'
        GROUP BY rtl.requisition_line_id
      ) ret_sum ON ret_sum.requisition_line_id = rl.id
      WHERE (rl.quantity - COALESCE(ret_sum.returned, 0)) > 0
      ORDER BY rl.created_at ASC
    `);
        const [{ count: receivingCount }] = await this.dataSource.query(`SELECT COUNT(*)::text AS count FROM inventory.lots WHERE to_char(received_at, 'YYYY-MM') = $1`, [targetMonth]);
        const partBalances = await this.dataSource.query(`
      SELECT
        i.id AS "partId", i.description, i.stock_code AS "stockCode",
        COALESCE(b.balance, 0)::text AS balance,
        COALESCE(b.reserved, 0)::text AS reserved,
        COALESCE(b.available, 0)::text AS available
      FROM inventory.items i
      LEFT JOIN inventory.part_balances_available b ON b.part_id = i.id
      ORDER BY i.description
    `);
        return {
            month: targetMonth,
            totalSales,
            salesByCustomer: salesByCustomerRows,
            requisitionsByRequester: requisitionsByRequester.map((r) => ({ ...r, count: Number(r.count) })),
            itemsIssuedNotReturned,
            receivingCount: Number(receivingCount),
            partBalances,
        };
    }
};
exports.DashboardService = DashboardService;
exports.DashboardService = DashboardService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.DataSource,
        request_expiry_service_1.RequestExpiryService])
], DashboardService);
