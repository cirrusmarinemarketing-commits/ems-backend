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
exports.RoleService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const role_entity_1 = require("./entities/role.entity");
const db_error_util_1 = require("../../../common/db-error.util");
const permissions_service_1 = require("../../auth/permissions.service");
const SETTINGS_UPDATE_CODE = 'settings.update';
let RoleService = class RoleService {
    constructor(roleRepository, dataSource, 
    // [HR module creation flows, claude_prompt.txt] Used only to enforce
    // "Only users holding the Owner or Admin role may create system
    // roles" -- a service-layer check, not just a UI hint, per the task's
    // own instruction.
    permissionsService) {
        this.roleRepository = roleRepository;
        this.dataSource = dataSource;
        this.permissionsService = permissionsService;
    }
    // [HR module creation flows, claude_prompt.txt] "validating that the
    // department exists and is active" -- same active-only rule
    // UserAccessService.resolveDepartmentId already enforces for account
    // creation, applied here by id instead of name/code (the role-creation
    // UI already has the department's real id from its own department-list
    // fetch, so there's no name/code to resolve).
    async assertDepartmentExistsAndActive(departmentId) {
        const rows = await this.dataSource.query(`SELECT id FROM core.departments WHERE id = $1 AND is_active = true`, [departmentId]);
        if (!rows.length) {
            throw new common_1.BadRequestException(`Department ${departmentId} does not exist or is inactive`);
        }
    }
    findAll() {
        return this.roleRepository.find({ order: { createdAt: 'DESC' } });
    }
    async findAllWithUserCounts() {
        const rows = await this.dataSource.query(`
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
      GROUP BY r.id
      ORDER BY r.created_at DESC
    `);
        return rows.map((r) => ({
            ...r,
            userCount: Number(r.userCount),
        }));
    }
    findOne(id) {
        return this.roleRepository.findOne({ where: { id } });
    }
    // [hr.team_members merge, Stage 2] Same reasoning as findAllWithUserCounts above.
    async findOneWithUserCount(id) {
        const rows = await this.dataSource.query(`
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
      `, [id]);
        if (!rows[0])
            return null;
        return {
            ...rows[0],
            userCount: Number(rows[0].userCount),
        };
    }
    async findGrantedPermissionIds(id) {
        await this.getOrThrow(id);
        const rows = await this.dataSource.query(`SELECT permission_id FROM core.role_permissions WHERE role_id = $1`, [id]);
        return rows.map((r) => r.permission_id);
    }
    async getOrThrow(id) {
        const role = await this.findOne(id);
        if (!role)
            throw new common_1.NotFoundException(`Role ${id} not found`);
        return role;
    }
    // [HR module creation flows, claude_prompt.txt] "A system role must not
    // take a department" / "a department role" requires one, matching
    // core.roles' own trg_validate_role_department_required trigger exactly
    // -- these two checks exist so a caller gets a clear 400 instead of a
    // raw database trigger exception, not because the trigger itself is
    // insufficient.
    async create(dto, createdBy) {
        const isSystemRole = dto.isSystemRole ?? false;
        if (isSystemRole) {
            await this.permissionsService.assertIsOwnerOrAdmin(createdBy, 'create a system role');
            if (dto.departmentId) {
                throw new common_1.BadRequestException('A system role cannot be assigned a department');
            }
        }
        else {
            if (!dto.departmentId) {
                throw new common_1.BadRequestException('departmentId is required for a department role');
            }
            await this.assertDepartmentExistsAndActive(dto.departmentId);
        }
        const entity = this.roleRepository.create({
            name: dto.name,
            description: dto.description ?? null,
            isSystemRole,
            departmentId: isSystemRole ? null : dto.departmentId,
            createdBy,
        });
        try {
            return await this.roleRepository.save(entity);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
    async update(id, dto) {
        const role = await this.getOrThrow(id);
        if (role.isSystemRole) {
            throw new common_1.ForbiddenException(`"${role.name}" is a system role and cannot be renamed or edited`);
        }
        if (dto.departmentId !== undefined) {
            await this.assertDepartmentExistsAndActive(dto.departmentId);
        }
        try {
            await this.roleRepository.update({ id }, dto);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.getOrThrow(id);
    }
    async remove(id) {
        const role = await this.getOrThrow(id);
        if (role.isSystemRole) {
            throw new common_1.ForbiddenException(`"${role.name}" is a system role and cannot be deleted`);
        }
        const [{ count }] = await this.dataSource.query(`SELECT COUNT(*)::int AS count FROM core.user_roles WHERE role_id = $1`, [id]);
        if (count > 0) {
            throw new common_1.ConflictException(`"${role.name}" is currently assigned to ${count} user(s) -- reassign them to a different role before deleting it`);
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
    async countActiveUsersWithSettingsUpdateExcludingRole(excludeRoleId) {
        const rows = await this.dataSource.query(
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
      `, [SETTINGS_UPDATE_CODE, excludeRoleId]);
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
    async replacePermissions(id, permissionIds) {
        const role = await this.getOrThrow(id);
        const settingsUpdatePermission = await this.dataSource.query(`SELECT id FROM core.permissions WHERE code = $1`, [SETTINGS_UPDATE_CODE]);
        const settingsUpdateId = settingsUpdatePermission[0]?.id;
        const isRemovingSettingsUpdate = settingsUpdateId && !permissionIds.includes(settingsUpdateId);
        if (isRemovingSettingsUpdate) {
            const remaining = await this.countActiveUsersWithSettingsUpdateExcludingRole(id);
            if (remaining === 0) {
                throw new common_1.ConflictException(`Removing settings.update from "${role.name}" would leave zero active users able to manage roles and permissions -- grant settings.update to another role first`);
            }
        }
        const queryRunner = this.dataSource.createQueryRunner();
        await queryRunner.connect();
        await queryRunner.startTransaction();
        try {
            const existing = await queryRunner.query(`SELECT permission_id FROM core.role_permissions WHERE role_id = $1`, [id]);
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
        }
        catch (err) {
            await queryRunner.rollbackTransaction();
            throw err;
        }
        finally {
            await queryRunner.release();
        }
    }
};
exports.RoleService = RoleService;
exports.RoleService = RoleService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(role_entity_1.Role)),
    __param(1, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.DataSource,
        permissions_service_1.PermissionsService])
], RoleService);
