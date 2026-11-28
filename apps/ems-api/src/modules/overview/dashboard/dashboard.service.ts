import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

// Dashboard has no table of its own - it's a read-only aggregator over other
// modules' tables. Raw queries are used here instead of injecting every
// other module's repository, to keep this module dependency-free from the
// rest of the module graph.
@Injectable()
export class DashboardService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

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
}
