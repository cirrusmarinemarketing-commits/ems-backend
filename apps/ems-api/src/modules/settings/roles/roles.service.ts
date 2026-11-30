import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Role } from './entities/role.entity';
import { rethrowDbError } from '../../../common/db-error.util';
import { PermissionsService } from '../../auth/permissions.service';

const SETTINGS_UPDATE_CODE = 'settings.update';

@Injectable()
export class RoleService {
  constructor(
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    @InjectDataSource() private readonly dataSource: DataSource,
    // [HR module creation flows, claude_prompt.txt] Used only to enforce
    // "Only users holding the Owner or Admin role may create system
    // roles" -- a service-layer check, not just a UI hint, per the task's
    // own instruction.
    private readonly permissionsService: PermissionsService,
  ) {}

  // [HR module creation flows, claude_prompt.txt] "validating that the
  // department exists and is active" -- same active-only rule
  // UserAccessService.resolveDepartmentId already enforces for account
  // creation, applied here by id instead of name/code (the role-creation
  // UI already has the department's real id from its own department-list
  // fetch, so there's no name/code to resolve).
  private async assertDepartmentExistsAndActive(departmentId: string): Promise<void> {
    const rows: { id: string }[] = await this.dataSource.query(
      `SELECT id FROM core.departments WHERE id = $1 AND is_active = true`,
      [departmentId],
    );
    if (!rows.length) {
      throw new BadRequestException(`Department ${departmentId} does not exist or is inactive`);
    }
  }

  findAll(): Promise<Role[]> {
    return this.roleRepository.find({ order: { createdAt: 'DESC' } });
  }

  // [Company/department/role rules, claude_prompt.txt] "The roles list
  // endpoint can be filtered by departmentId and can return system roles
  // only" -- the existing endpoint had no filtering at all. `systemOnly`
  // and `departmentId` are mutually exclusive filter modes, matched to
  // the two account types; passing neither returns every role, unchanged
  // from before.
  async findAllWithUserCounts(
    departmentId?: string,
    systemOnly?: boolean,
  ): Promise<(Role & { userCount: number })[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (systemOnly) {
      conditions.push('r.is_system_role = true');
    } else if (departmentId) {
      params.push(departmentId);
      conditions.push(`r.department_id = $${params.length}`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows: (Role & { userCount: string })[] = await this.dataSource.query(
      `
      SELECT
        r.id,
        r.name,
        r.description,
        r.is_system_role AS "isSystemRole",
        r.department_id AS "departmentId",
        r.created_at AS "createdAt",
        r.updated_at AS "updatedAt",
        r.created_by AS "createdBy",
        COUNT(u.id)::int AS "userCount"
      FROM core.roles r
      LEFT JOIN core.user_roles ur ON ur.role_id = r.id
      LEFT JOIN core.users u ON u.id = ur.user_id
      ${where}
      GROUP BY r.id
      ORDER BY r.created_at DESC
      `,
      params,
    );

    return rows.map((r) => ({
      ...r,
      userCount: Number(r.userCount),
    }));
  }

  findOne(id: string): Promise<Role | null> {
    return this.roleRepository.findOne({ where: { id } });
  }

  // [hr.team_members merge, Stage 2] Same reasoning as findAllWithUserCounts above.
  async findOneWithUserCount(
    id: string,
  ): Promise<(Role & { userCount: number }) | null> {
    const rows: (Role & { userCount: string })[] = await this.dataSource.query(
      `
      SELECT
        r.id,
        r.name,
        r.description,
        r.is_system_role AS "isSystemRole",
        r.department_id AS "departmentId",
        r.created_at AS "createdAt",
        r.updated_at AS "updatedAt",
        r.created_by AS "createdBy",
        COUNT(u.id)::int AS "userCount"
      FROM core.roles r
      LEFT JOIN core.user_roles ur ON ur.role_id = r.id
      LEFT JOIN core.users u ON u.id = ur.user_id
      WHERE r.id = $1
      GROUP BY r.id
      `,
      [id],
    );

    if (!rows[0]) return null;

    return {
      ...rows[0],
      userCount: Number(rows[0].userCount),
    };
  }

  async findGrantedPermissionIds(id: string): Promise<string[]> {
    await this.getOrThrow(id);
    const rows: { permission_id: string }[] = await this.dataSource.query(
      `SELECT permission_id FROM core.role_permissions WHERE role_id = $1`,
      [id],
    );
    return rows.map((r) => r.permission_id);
  }

  private async getOrThrow(id: string): Promise<Role> {
    const role = await this.findOne(id);
    if (!role) throw new NotFoundException(`Role ${id} not found`);
    return role;
  }

  // [HR module creation flows, claude_prompt.txt] "A system role must not
  // take a department" / "a department role" requires one, matching
  // core.roles' own trg_validate_role_department_required trigger exactly
  // -- these two checks exist so a caller gets a clear 400 instead of a
  // raw database trigger exception, not because the trigger itself is
  // insufficient.
  async create(
    dto: { name: string; description?: string; isSystemRole?: boolean; departmentId?: string },
    createdBy: string,
  ): Promise<Role> {
    const isSystemRole = dto.isSystemRole ?? false;

    if (isSystemRole) {
      await this.permissionsService.assertIsOwnerOrAdmin(createdBy, 'create a system role');
      if (dto.departmentId) {
        throw new BadRequestException('A system role cannot be assigned a department');
      }
    } else {
      if (!dto.departmentId) {
        throw new BadRequestException('departmentId is required for a department role');
      }
      await this.assertDepartmentExistsAndActive(dto.departmentId);
    }

    const entity = this.roleRepository.create({
      name: dto.name,
      description: dto.description ?? null,
      isSystemRole,
      departmentId: isSystemRole ? null : (dto.departmentId as string),
      createdBy,
    });
    try {
      return await this.roleRepository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }

  // [Company/department/role rules, claude_prompt.txt] Shared by
  // `update()` and `remove()` -- "a role's type and department cannot be
  // changed while it has holders."
  private async countHolders(id: string): Promise<number> {
    const [{ count }]: { count: number }[] = await this.dataSource.query(
      `SELECT COUNT(*)::int AS count FROM core.user_roles WHERE role_id = $1`,
      [id],
    );
    return count;
  }

  async update(id: string, dto: { name?: string; description?: string; departmentId?: string }): Promise<Role> {
    const role = await this.getOrThrow(id);
    if (role.isSystemRole) {
      throw new ForbiddenException(`"${role.name}" is a system role and cannot be renamed or edited`);
    }
    // [Company/department/role rules, claude_prompt.txt] Part 1.2: "type
    // and department are read-only whenever the role has holders... do
    // not let the user attempt a change the database would reject" --
    // this is the database's own trigger fact, surfaced here as a clean
    // 400 instead of a raw trigger exception. A no-op "change" (same
    // department resubmitted) is not blocked.
    if (dto.departmentId !== undefined && dto.departmentId !== role.departmentId) {
      const holderCount = await this.countHolders(id);
      if (holderCount > 0) {
        throw new BadRequestException(
          `Cannot change department: "${role.name}" currently has ${holderCount} holder(s)`,
        );
      }
      await this.assertDepartmentExistsAndActive(dto.departmentId);
    }
    try {
      await this.roleRepository.update({ id }, dto);
    } catch (err) {
      rethrowDbError(err);
    }
    return this.getOrThrow(id);
  }

  async remove(id: string): Promise<void> {
    const role = await this.getOrThrow(id);
    if (role.isSystemRole) {
      throw new ForbiddenException(`"${role.name}" is a system role and cannot be deleted`);
    }
    const count = await this.countHolders(id);
    if (count > 0) {
      throw new ConflictException(
        `"${role.name}" is currently assigned to ${count} user(s) -- reassign them to a different role before deleting it`,
      );
    }
    await this.roleRepository.delete({ id });
  }

  // Counts distinct ACTIVE users who would hold settings.update after
  // excluding grants that flow through excludeRoleId. Used to simulate
  // "what if this role's grant of settings.update were removed" without
  // actually applying the change first.
  //
  // [hr.team_members merge, Stage 2] Same reasoning as
  // UserAccessService.countOtherActiveUsersWithSettingsUpdate -- a
  // can_login = false row can never exercise settings.update, so it must
  // not count toward "someone can still manage permissions."
  private async countActiveUsersWithSettingsUpdateExcludingRole(excludeRoleId: string): Promise<number> {
    const rows: { count: number }[] = await this.dataSource.query(
      // claude_prompt.txt ("update the backend code so it matches this
      // schema"): is_active moved to core.user_accounts.
      `
      SELECT COUNT(DISTINCT u.id)::int AS count
      FROM core.users u
      JOIN core.user_accounts a ON a.user_id = u.id
      JOIN core.user_roles ur ON ur.user_id = u.id AND ur.role_id != $2
      JOIN core.role_permissions rp ON rp.role_id = ur.role_id
      JOIN core.permissions p ON p.id = rp.permission_id AND p.code = $1
      WHERE a.is_active = true
      `,
      [SETTINGS_UPDATE_CODE, excludeRoleId],
    );
    return rows[0]?.count ?? 0;
  }

  // [System-role permission editing] A system role's *identity* stays fixed
  // -- update()/remove() above still reject rename/delete for is_system_role
  // unconditionally, unchanged. Only this one restriction is relaxed: which
  // permissions a system role holds is now editable, same as a custom role,
  // so real cleanup of Staff/Manager/etc.'s grants can happen through the
  // UI instead of being locked out entirely. The zero-settings.update-
  // holders guardrail right below applies identically either way -- if
  // anything it matters more now, since system roles are where real users
  // actually live.
  async replacePermissions(id: string, permissionIds: string[]): Promise<void> {
    const role = await this.getOrThrow(id);

    const settingsUpdatePermission: { id: string }[] = await this.dataSource.query(
      `SELECT id FROM core.permissions WHERE code = $1`,
      [SETTINGS_UPDATE_CODE],
    );
    const settingsUpdateId = settingsUpdatePermission[0]?.id;
    const isRemovingSettingsUpdate = settingsUpdateId && !permissionIds.includes(settingsUpdateId);
    if (isRemovingSettingsUpdate) {
      const remaining = await this.countActiveUsersWithSettingsUpdateExcludingRole(id);
      if (remaining === 0) {
        throw new ConflictException(
          `Removing settings.update from "${role.name}" would leave zero active users able to manage roles and permissions -- grant settings.update to another role first`,
        );
      }
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      const existing: { permission_id: string }[] = await queryRunner.query(
        `SELECT permission_id FROM core.role_permissions WHERE role_id = $1`,
        [id],
      );
      const existingIds = new Set(existing.map((r) => r.permission_id));
      const newIds = new Set(permissionIds);
      const toRemove = [...existingIds].filter((x) => !newIds.has(x));
      const toAdd = [...newIds].filter((x) => !existingIds.has(x));

      if (toRemove.length > 0) {
        await queryRunner.query(`DELETE FROM core.role_permissions WHERE role_id = $1 AND permission_id = ANY($2::uuid[])`, [
          id,
          toRemove,
        ]);
      }
      if (toAdd.length > 0) {
        const values = toAdd.map((_, i) => `($1, $${i + 2})`).join(', ');
        await queryRunner.query(`INSERT INTO core.role_permissions (role_id, permission_id) VALUES ${values}`, [id, ...toAdd]);
      }
      await queryRunner.commitTransaction();
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }
}
