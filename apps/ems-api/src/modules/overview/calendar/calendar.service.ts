import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

// No dedicated calendar table exists in database/schema.sql -- this is a
// read-only view unioning due-date-like fields from a few real tables, not a
// persisted resource. The v1 "reminder" branch (notify.reminders) is
// dropped: v2 folded reminders into core.notifications, which has no
// due-date field (it's an alert, not a scheduled item) -- see DATABASE_V2.md
// §17.
@Injectable()
export class CalendarService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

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
}
