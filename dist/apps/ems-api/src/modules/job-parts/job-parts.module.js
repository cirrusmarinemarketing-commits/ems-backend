"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.JobPartModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const job_part_entity_1 = require("./entities/job-part.entity");
const job_part_usage_entity_1 = require("./entities/job-part-usage.entity");
const job_part_stock_reservation_entity_1 = require("./entities/job-part-stock-reservation.entity");
const job_parts_controller_1 = require("./job-parts.controller");
const job_parts_service_1 = require("./job-parts.service");
const items_module_1 = require("../inventory/items/items.module");
const work_orders_module_1 = require("../work-orders/work-orders.module");
const team_members_module_1 = require("../team-members/team-members.module");
const work_assignments_module_1 = require("../work-assignments/work-assignments.module");
const auth_module_1 = require("../auth/auth.module");
const user_entity_1 = require("../user-access/entities/user.entity");
const warehouses_module_1 = require("../inventory/warehouses/warehouses.module");
const stock_reservations_module_1 = require("../inventory/stock-reservations/stock-reservations.module");
const work_sessions_module_1 = require("../work-sessions/work-sessions.module");
let JobPartModule = class JobPartModule {
};
exports.JobPartModule = JobPartModule;
exports.JobPartModule = JobPartModule = __decorate([
    (0, common_1.Module)({
        // InventoryItemModule: job_parts.create() snapshots part_name/unit/
        // unitCost/unitSellPrice from the catalog item when itemId is given
        // (INVENTORY_PARTS_PROPOSAL.md §6). [Job Parts / Actual Usage]
        // WorkOrderModule: the completed-Work-Order restriction on create/issue/
        // use -- WorkOrderModule only references JobPartModule in a comment, not
        // an actual import, so this introduces no circular dependency.
        // [v31] JobPartUsage: the per-technician usage-attribution ledger.
        // [Phase 1 — Authorization Hardening] TeamMemberModule/WorkAssignmentModule/
        // AuthModule added so the controller can resolve "who is the caller" and
        // "what are they assigned to" -- identical wiring to work-orders.module.ts
        // for the exact same reason. TypeOrmModule.forFeature([User]) here too --
        // JwtAuthGuard (from AuthModule) needs @InjectRepository(User) resolvable
        // in whichever module actually instantiates it via @UseGuards(); AuthModule
        // doesn't export TypeOrmModule, so every consumer re-declares it (same
        // pattern as TechnicianReportModule/WorkOrderModule).
        // [Merge step 4g] InventoryClientModule (the HTTP client to inventory_sys)
        // is gone -- WarehousesModule/StockReservationsModule replace it with real
        // in-process DI, now that warehouses/stock_reservations live in this app
        // too. See JobPartService/JobPartController for the call-site changes and
        // PROGRESS_LOG.md for the full before/after.
        imports: [
            typeorm_1.TypeOrmModule.forFeature([job_part_entity_1.JobPart, job_part_usage_entity_1.JobPartUsage, job_part_stock_reservation_entity_1.JobPartStockReservation, user_entity_1.User]),
            items_module_1.InventoryItemModule,
            work_orders_module_1.WorkOrderModule,
            team_members_module_1.TeamMemberModule,
            work_assignments_module_1.WorkAssignmentModule,
            auth_module_1.AuthModule,
            warehouses_module_1.WarehousesModule,
            stock_reservations_module_1.StockReservationsModule,
            // [Session-scoped job parts] So JobPartService can auto-detect the
            // caller's own active work session at create() time -- see that
            // method's own comment. WorkSessionModule doesn't import JobPartModule
            // (confirmed against its own module file), so this introduces no
            // circular dependency.
            work_sessions_module_1.WorkSessionModule,
        ],
        controllers: [job_parts_controller_1.JobPartController],
        providers: [job_parts_service_1.JobPartService],
        exports: [job_parts_service_1.JobPartService],
    })
], JobPartModule);
