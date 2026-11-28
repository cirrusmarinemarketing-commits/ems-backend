import { Module } from '@nestjs/common';
import { OrganizationModule } from './organization/organization.module';
import { NotificationPreferenceModule } from './notification-preferences/notification-preferences.module';
import { WorkflowRuleModule } from './workflow-rules/workflow-rules.module';
import { AuditLogModule } from './audit-logs/audit-logs.module';
import { RoleModule } from './roles/roles.module';
import { PermissionModule } from './permissions/permissions.module';
import { SystemModuleModule } from './modules/modules.module';

@Module({
  imports: [
    OrganizationModule,
    NotificationPreferenceModule,
    WorkflowRuleModule,
    AuditLogModule,
    RoleModule,
    PermissionModule,
    SystemModuleModule,
  ],
})
export class SettingsModule {}
