import { Module } from '@nestjs/common';
import { DashboardModule } from './dashboard/dashboard.module';
import { ActivityLogEntryModule } from './activity-feed/activity-feed.module';
import { NotificationModule } from './notifications/notifications.module';
import { CalendarModule } from './calendar/calendar.module';
import { ReminderModule } from './reminders/reminders.module';

@Module({
  imports: [DashboardModule, ActivityLogEntryModule, NotificationModule, CalendarModule, ReminderModule],
})
export class OverviewModule {}
