import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

@Injectable()
export class PermissionsService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async getPermissionCodesForUser(userId: string): Promise<Set<string>> {
    const rows: { code: string }[] = await this.dataSource.query(
      `
      SELECT DISTINCT p.code
      FROM core.user_roles ur
      JOIN core.role_permissions rp ON rp.role_id = ur.role_id
      JOIN core.permissions p ON p.id = rp.permission_id
      WHERE ur.user_id = $1
      `,
      [userId],
    );
    return new Set(rows.map((r) => r.code));
  }

  async getPermissionDomain(code: string): Promise<'field' | 'office' | 'shared' | null> {
    const rows: { domain: 'field' | 'office' | 'shared' }[] = await this.dataSource.query(
      `SELECT domain FROM core.permissions WHERE code = $1`,
      [code],
    );
    return rows[0]?.domain ?? null;
  }

  // claude_prompt.txt ("update the backend code so it matches this
  // schema"): access_scope moved to core.user_accounts.
  async getAccessScope(userId: string): Promise<'field_only' | 'office_only' | 'hybrid' | null> {
    const rows: { access_scope: 'field_only' | 'office_only' | 'hybrid' | null }[] = await this.dataSource.query(
      `SELECT access_scope FROM core.user_accounts WHERE user_id = $1`,
      [userId],
    );
    return rows[0]?.access_scope ?? null;
  }

  async getRolesForUser(userId: string): Promise<string[]> {
    const rows: { name: string }[] = await this.dataSource.query(
      `
      SELECT r.name
      FROM core.user_roles ur
      JOIN core.roles r ON r.id = ur.role_id
      WHERE ur.user_id = $1
      ORDER BY r.name
      `,
      [userId],
    );
    return rows.map((r) => r.name);
  }

  // Centralized permission+access-scope check -- shared by PermissionGuard
  // (controller layer) and any service-layer caller that needs to enforce
  // authorization using a permission code decided at runtime (e.g. the
  // quotation status endpoint's dynamic sales.update/sales.approve choice).
  // Previously this composed check existed only inlined inside
  // PermissionGuard.canActivate; extracting it here means both layers now
  // share one implementation instead of risking two inconsistent copies.
  async assertPermission(userId: string, code: string): Promise<void> {
    const codes = await this.getPermissionCodesForUser(userId);
    if (!codes.has(code)) {
      throw new ForbiddenException(`Missing permission: ${code}`, { errorCode: 'PERMISSION_DENIED' });
    }
    const domain = await this.getPermissionDomain(code);
    if (domain && domain !== 'shared') {
      const scope = await this.getAccessScope(userId);
      if (scope && scope !== 'hybrid' && scope !== `${domain}_only`) {
        throw new ForbiddenException(
          `Missing permission: ${code} (this account's access scope is ${scope}, but ${code} is an ${domain}-side permission)`,
          { errorCode: 'PERMISSION_DENIED' },
        );
      }
    }
  }

  async isTechnician(userId: string): Promise<boolean> {
    const rows: { exists: boolean }[] = await this.dataSource.query(
      `
      SELECT EXISTS (
        SELECT 1 FROM core.user_roles ur
        JOIN core.roles r ON r.id = ur.role_id
        WHERE ur.user_id = $1 AND r.name = 'Technician'
      ) AS exists
      `,
      [userId],
    );
    return rows[0]?.exists ?? false;
  }
  async assertIsTechnician(userId: string, action: string): Promise<void> {
    if (!(await this.isTechnician(userId))) {
      throw new ForbiddenException(`Only technician accounts can ${action}`);
    }
  }

  // [HR module creation flows, claude_prompt.txt] "Only users holding the
  // Owner or Admin role may create system roles. This must be enforced in
  // the backend, not only hidden in the UI." Checked by role NAME, same
  // pattern as isTechnician above -- this app has no separate "is this a
  // system-role-holder" flag to key off of instead.
  async isOwnerOrAdmin(userId: string): Promise<boolean> {
    const rows: { exists: boolean }[] = await this.dataSource.query(
      `
      SELECT EXISTS (
        SELECT 1 FROM core.user_roles ur
        JOIN core.roles r ON r.id = ur.role_id
        WHERE ur.user_id = $1 AND r.name IN ('Owner', 'Admin')
      ) AS exists
      `,
      [userId],
    );
    return rows[0]?.exists ?? false;
  }
  async assertIsOwnerOrAdmin(userId: string, action: string): Promise<void> {
    if (!(await this.isOwnerOrAdmin(userId))) {
      throw new ForbiddenException(`Only Owner or Admin accounts can ${action}`);
    }
  }
}
