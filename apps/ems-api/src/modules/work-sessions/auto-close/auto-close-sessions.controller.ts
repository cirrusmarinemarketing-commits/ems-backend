import { Controller, Post, UseGuards } from '@nestjs/common';
import { AutoCloseSessionsTask } from './auto-close-sessions.task';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

// [Attendance/technician-report flow redesign, Part 4 verification] Kept as
// a real, long-term endpoint (mirrors inventory_sys's own
// POST /tasks/run-overdue-check) rather than removed after verification --
// a way to force-run the auto-close job on demand is a genuinely useful
// ops action, not just test scaffolding. Gated on attendance.update
// (Owner/Admin/Manager, per the seeded RBAC graph) rather than bare
// JwtAuthGuard -- unlike inventory_sys, this app already has a real
// permission system, and this is exactly the kind of administrative/
// maintenance action the "update"-tier convention elsewhere in this repo
// already gates.
@Controller('work-sessions')
export class AutoCloseSessionsController {
  constructor(private readonly task: AutoCloseSessionsTask) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('attendance.update')
  @Post('auto-close/run')
  async runAutoClose() {
    const result = await this.task.run();
    return { message: 'Auto-close run completed', ...result };
  }
}
