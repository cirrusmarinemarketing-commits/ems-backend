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
exports.CalendarService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
// No dedicated calendar table exists in database/schema.sql -- this is a
// read-only view unioning due-date-like fields from a few real tables, not a
// persisted resource. The v1 "reminder" branch (notify.reminders) is
// dropped: v2 folded reminders into core.notifications, which has no
// due-date field (it's an alert, not a scheduled item) -- see DATABASE_V2.md
// §17.
let CalendarService = class CalendarService {
    constructor(dataSource) {
        this.dataSource = dataSource;
    }
    // [One user column per person link, pass 2 -- PROGRESS_LOG.md v31]
    // hr.leave_requests.employee_name is dropped -- the leave_request branch's
    // label now comes from a JOIN to core.users (LEFT, since employee_id is
    // nullable on that table) instead of the stored text copy.
    async getUpcoming() {
        return this.dataSource.query(`
      SELECT 'task' AS source, id, title AS label, due_date AS date
        FROM projects.tasks WHERE due_date IS NOT NULL
      UNION ALL
      SELECT 'leave_request', lr.id, u.name, lr.end_date
        FROM hr.leave_requests lr LEFT JOIN core.users u ON u.id = lr.employee_id
        WHERE lr.status = 'approved'
      UNION ALL
      SELECT 'maintenance_schedule', id, title, scheduled_date
        FROM operations.maintenance_schedules WHERE status NOT IN ('completed','cancelled')
      ORDER BY date ASC NULLS LAST
      LIMIT 100
    `);
    }
};
exports.CalendarService = CalendarService;
exports.CalendarService = CalendarService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.DataSource])
], CalendarService);
