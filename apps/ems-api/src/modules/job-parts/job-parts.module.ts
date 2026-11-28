import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JobPart } from './entities/job-part.entity';
import { JobPartUsage } from './entities/job-part-usage.entity';
import { JobPartStockReservation } from './entities/job-part-stock-reservation.entity';
import { JobPartController } from './job-parts.controller';
import { JobPartService } from './job-parts.service';
import { InventoryItemModule } from '../inventory/items/items.module';
import { WorkOrderModule } from '../work-orders/work-orders.module';
import { TeamMemberModule } from '../team-members/team-members.module';
import { WorkAssignmentModule } from '../work-assignments/work-assignments.module';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';
import { WarehousesModule } from '../inventory/warehouses/warehouses.module';
import { StockReservationsModule } from '../inventory/stock-reservations/stock-reservations.module';
import { WorkSessionModule } from '../work-sessions/work-sessions.module';

@Module({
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
    TypeOrmModule.forFeature([JobPart, JobPartUsage, JobPartStockReservation, User]),
    InventoryItemModule,
    WorkOrderModule,
    TeamMemberModule,
    WorkAssignmentModule,
    AuthModule,
    WarehousesModule,
    StockReservationsModule,
    // [Session-scoped job parts] So JobPartService can auto-detect the
    // caller's own active work session at create() time -- see that
    // method's own comment. WorkSessionModule doesn't import JobPartModule
    // (confirmed against its own module file), so this introduces no
    // circular dependency.
    WorkSessionModule,
  ],
  controllers: [JobPartController],
  providers: [JobPartService],
  exports: [JobPartService],
})
export class JobPartModule {}
