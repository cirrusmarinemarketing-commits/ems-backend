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
// Dashboard has no table of its own - it's a read-only aggregator over other
// modules' tables. Raw queries are used here instead of injecting every
// other module's repository, to keep this module dependency-free from the
// rest of the module graph.
let DashboardService = class DashboardService {
    constructor(dataSource) {
        this.dataSource = dataSource;
    }
    async getSummary() {
        const [row] = await this.dataSource.query(`
      SELECT
        (SELECT COUNT(*) FROM projects.projects WHERE status = 'active') AS active_projects,
        (SELECT COUNT(*) FROM operations.work_orders WHERE status IN ('open','in_progress')) AS open_work_orders,
        (SELECT COUNT(*) FROM hr.leave_requests WHERE status = 'pending') AS pending_leave_requests,
        (SELECT COUNT(*) FROM hr.expense_claims WHERE status = 'submitted') AS pending_expense_claims,
        (SELECT COUNT(*) FROM operations.safety_incidents WHERE status <> 'closed') AS open_safety_incidents
    `);
        return {
            activeProjects: Number(row.active_projects),
            openWorkOrders: Number(row.open_work_orders),
            pendingLeaveRequests: Number(row.pending_leave_requests),
            pendingExpenseClaims: Number(row.pending_expense_claims),
            openSafetyIncidents: Number(row.open_safety_incidents),
        };
    }
};
exports.DashboardService = DashboardService;
exports.DashboardService = DashboardService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.DataSource])
], DashboardService);
