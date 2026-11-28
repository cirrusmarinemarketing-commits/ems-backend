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
exports.UserAccessService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const user_entity_1 = require("./entities/user.entity");
const user_account_entity_1 = require("./entities/user-account.entity");
const user_profile_entity_1 = require("./entities/user-profile.entity");
const password_util_1 = require("../../common/password.util");
const db_error_util_1 = require("../../common/db-error.util");
const user_deletion_util_1 = require("../../common/user-deletion.util");
const attach_is_technician_util_1 = require("../../common/attach-is-technician.util");
const profile_photo_util_1 = require("../../common/profile-photo.util");
const storage_service_1 = require("../storage/storage.service");
const SETTINGS_UPDATE_CODE = 'settings.update';
let UserAccessService = class UserAccessService {
    constructor(userRepository, dataSource, storageService) {
        this.userRepository = userRepository;
        this.dataSource = dataSource;
        this.storageService = storageService;
    }
    // --------------------------------------------------
    // USER QUERIES
    // --------------------------------------------------
    // claude_prompt.txt ("update the backend code so it matches this
    // schema"): isActive/accessScope moved to core.user_accounts -- the User
    // entity no longer carries them as real columns, so every read path
    // merges them back in from there to keep the existing API response
    // shape unchanged.
    async attachAccountFields(users) {
        if (users.length === 0)
            return users;
        const accounts = await this.dataSource.query(`SELECT user_id, is_active, access_scope FROM core.user_accounts WHERE user_id = ANY($1::uuid[])`, [users.map((u) => u.id)]);
        const byId = new Map(accounts.map((a) => [a.user_id, a]));
        for (const user of users) {
            const account = byId.get(user.id);
            user.isActive = account?.is_active ?? false;
            user.accessScope = account?.access_scope ?? null;
        }
        return users;
    }
    async findAllUsers() {
        const rows = await this.userRepository.find({
            order: { createdAt: 'DESC' },
        });
        const withTechnician = await (0, attach_is_technician_util_1.attachIsTechnician)(this.dataSource.manager, rows);
        return this.attachAccountFields(withTechnician);
    }
    async findOne(id) {
        const row = await this.userRepository.findOne({
            where: { id },
        });
        if (!row)
            return null;
        const [result] = await (0, attach_is_technician_util_1.attachIsTechnician)(this.dataSource.manager, [row]);
        await this.attachAccountFields([result]);
        return result;
    }
    // Detailed user information for User Management
    async findUserDetails(id) {
        const user = await this.findOne(id);
        if (!user) {
            throw new common_1.NotFoundException(`User ${id} not found`);
        }
        const rows = await this.dataSource.query(`
      SELECT
        u.id,
        u.department_id AS "departmentId",
        u.created_at AS "createdAt",
        u.updated_at AS "updatedAt",

        a.username,
        a.is_active AS "isActive",
        a.access_scope AS "accessScope",
        a.external_subject AS "externalSubject",
        a.last_login_at AS "lastLoginAt",

        p.first_name AS "firstName",
        p.last_name AS "lastName",
        p.email,
        p.phone,
        p.avatar_path AS "avatarPath",
        p.address,
        p.city,
        p.country

      FROM core.users u

      LEFT JOIN core.user_accounts a
        ON a.user_id = u.id

      LEFT JOIN core.user_profiles p
        ON p.user_id = u.id

      WHERE u.id = $1
      LIMIT 1
      `, [id]);
        if (!rows.length) {
            throw new common_1.NotFoundException(`User ${id} not found`);
        }
        return {
            ...rows[0],
            isTechnician: user.isTechnician,
        };
    }
    async findByEmail(email) {
        const rows = await this.dataSource.query(`
        SELECT user_id
        FROM core.user_profiles
        WHERE lower(email) = lower($1)
        LIMIT 1
        `, [email]);
        if (!rows.length)
            return null;
        return this.userRepository.findOne({
            where: { id: rows[0].user_id },
        });
    }
    async assertEmailAvailable(email, excludeId, manager) {
        const runner = manager ?? this.dataSource;
        const rows = await runner.query(`
        SELECT user_id
        FROM core.user_profiles
        WHERE lower(email) = lower($1)
          AND ($2::uuid IS NULL OR user_id != $2)
        LIMIT 1
        `, [email, excludeId ?? null]);
        if (rows.length) {
            throw new common_1.ConflictException(`Email ${email} is already used by another user`);
        }
    }
    async assertUsernameAvailable(username, excludeId, manager) {
        const runner = manager ?? this.dataSource;
        const rows = await runner.query(`
        SELECT user_id
        FROM core.user_accounts
        WHERE lower(username) = lower($1)
          AND ($2::uuid IS NULL OR user_id != $2)
        LIMIT 1
        `, [username, excludeId ?? null]);
        if (rows.length) {
            throw new common_1.ConflictException(`Username ${username} is already taken`);
        }
    }
    // --------------------------------------------------
    // DEPARTMENT
    // --------------------------------------------------
    async resolveDepartmentId(department, manager) {
        if (!department)
            return null;
        const rows = await manager.query(`
        SELECT id
        FROM core.departments
        WHERE is_active = true
          AND (
            lower(name) = lower($1)
            OR lower(code) = lower($1)
          )
        LIMIT 1
        `, [department]);
        if (!rows.length) {
            throw new common_1.BadRequestException(`Department "${department}" does not exist or is inactive`);
        }
        return rows[0].id;
    }
    // --------------------------------------------------
    // NAME HANDLING
    // --------------------------------------------------
    splitName(name) {
        const parts = name.trim().split(/\s+/);
        return {
            firstName: parts[0] ?? '',
            lastName: parts.length > 1
                ? parts.slice(1).join(' ')
                : null,
        };
    }
    // --------------------------------------------------
    // CREATE USER
    // --------------------------------------------------
    async createUser(dto, currentUserId, manager) {
        const execute = async (tx) => {
            await this.assertUsernameAvailable(dto.username, undefined, tx);
            if (dto.email) {
                await this.assertEmailAvailable(dto.email, undefined, tx);
            }
            if (dto.roleId && dto.roleIds !== undefined) {
                throw new common_1.BadRequestException('Please use either roleId or roleIds, not both');
            }
            const departmentId = await this.resolveDepartmentId(dto.department, tx);
            // Support both legacy roleId and new roleIds.
            const selectedRoleIds = dto.roleIds !== undefined
                ? dto.roleIds
                : dto.roleId
                    ? [dto.roleId]
                    : [];
            // Validate selected roles and department ownership.
            if (selectedRoleIds.length > 0) {
                const roles = await tx.query(`
          SELECT
            id,
            name,
            is_system_role,
            department_id
          FROM core.roles
          WHERE id = ANY($1::uuid[])
          FOR SHARE
          `, [selectedRoleIds]);
                if (roles.length !== selectedRoleIds.length) {
                    const foundIds = new Set(roles.map((role) => role.id));
                    const missingRoleId = selectedRoleIds.find((id) => !foundIds.has(id));
                    throw new common_1.BadRequestException(`Role ${missingRoleId} does not exist`);
                }
                for (const role of roles) {
                    // System roles are global.
                    if (role.is_system_role) {
                        continue;
                    }
                    // Custom roles must belong to the selected department.
                    if (!departmentId ||
                        role.department_id !== departmentId) {
                        throw new common_1.BadRequestException(`Custom Role "${role.name}" does not belong to the selected department`);
                    }
                }
            }
            const passwordHash = await (0, password_util_1.hashPassword)(dto.password);
            const userRepo = tx.getRepository(user_entity_1.User);
            const user = userRepo.create({
                departmentId,
            });
            const savedUser = await userRepo.save(user);
            // User Account
            // claude_prompt.txt ("update the backend code so it matches this
            // schema"): isActive/accessScope moved to core.user_accounts.
            await tx.getRepository(user_account_entity_1.UserAccount).save({
                userId: savedUser.id,
                username: dto.username,
                passwordHash,
                externalSubject: null,
                isActive: dto.isActive ?? true,
                accessScope: dto.accessScope ?? null,
            });
            // User Profile
            const { firstName, lastName } = this.splitName(dto.name);
            await tx.getRepository(user_profile_entity_1.UserProfile).save({
                userId: savedUser.id,
                firstName,
                lastName,
                email: dto.email ?? null,
                phone: dto.phone ?? null,
                address: dto.address ?? null,
                city: dto.city ?? null,
                country: dto.country ?? null,
            });
            // Employee record:
            // Create only when employment information is supplied.
            const hasEmployeeData = dto.employeeCode !== undefined ||
                dto.employmentType !== undefined ||
                dto.startDate !== undefined;
            if (hasEmployeeData) {
                await tx.query(`
          INSERT INTO core.employees (
            id,
            user_id,
            employee_code,
            start_date,
            employment_type,
            employment_status,
            created_at,
            updated_at
          )
          VALUES (
            gen_random_uuid(),
            $1,
            $2,
            $3,
            $4,
            'active',
            NOW(),
            NOW()
          )
          `, [
                    savedUser.id,
                    dto.employeeCode ?? null,
                    dto.startDate ?? null,
                    dto.employmentType ?? null,
                ]);
            }
            // Assign all selected roles.
            // Assignment is part of the same transaction as user creation.
            if (selectedRoleIds.length > 0) {
                const values = selectedRoleIds
                    .map((_, index) => `($1, $${index + 2}, $${selectedRoleIds.length + 2})`)
                    .join(', ');
                await tx.query(`
          INSERT INTO core.user_roles (
            user_id,
            role_id,
            assigned_by
          )
          VALUES ${values}
          `, [
                    savedUser.id,
                    ...selectedRoleIds,
                    currentUserId,
                ]);
            }
            const [result] = await (0, attach_is_technician_util_1.attachIsTechnician)(tx, [savedUser]);
            // claude_prompt.txt ("update the backend code so it matches this
            // schema"): isActive/accessScope now live in core.user_accounts --
            // populated directly from what was just written above, same values,
            // so the response shape is unchanged.
            result.isActive = dto.isActive ?? true;
            result.accessScope = dto.accessScope ?? null;
            return result;
        };
        try {
            if (manager) {
                return await execute(manager);
            }
            return await this.dataSource.transaction(execute);
        }
        catch (err) {
            (0, db_error_util_1.rethrowEmployeeCodeOrDbError)(err);
            throw err;
        }
    }
    // --------------------------------------------------
    // UPDATE USER
    // --------------------------------------------------
    async updateUser(id, dto) {
        const user = await this.userRepository.findOne({
            where: { id },
        });
        if (!user) {
            throw new common_1.NotFoundException(`User ${id} not found`);
        }
        try {
            await this.dataSource.transaction(async (manager) => {
                const accountRepo = manager.getRepository(user_account_entity_1.UserAccount);
                const profileRepo = manager.getRepository(user_profile_entity_1.UserProfile);
                const userRepo = manager.getRepository(user_entity_1.User);
                const account = await accountRepo.findOne({
                    where: { userId: id },
                });
                const profile = await profileRepo.findOne({
                    where: { userId: id },
                });
                if (!account || !profile) {
                    throw new common_1.NotFoundException('User account or profile not found');
                }
                if (dto.username !== undefined) {
                    await this.assertUsernameAvailable(dto.username, id, manager);
                    account.username = dto.username;
                }
                if (dto.password) {
                    account.passwordHash =
                        await (0, password_util_1.hashPassword)(dto.password);
                }
                if (dto.email !== undefined) {
                    if (dto.email) {
                        await this.assertEmailAvailable(dto.email, id, manager);
                    }
                    profile.email = dto.email || null;
                }
                if (dto.name !== undefined) {
                    const { firstName, lastName } = this.splitName(dto.name);
                    profile.firstName = firstName;
                    profile.lastName = lastName;
                }
                if (dto.phone !== undefined) {
                    profile.phone = dto.phone;
                }
                if (dto.address !== undefined) {
                    profile.address = dto.address;
                }
                if (dto.city !== undefined) {
                    profile.city = dto.city;
                }
                if (dto.country !== undefined) {
                    profile.country = dto.country;
                }
                // claude_prompt.txt ("update the backend code so it matches
                // this schema"): isActive/accessScope moved to
                // core.user_accounts.
                if (dto.isActive !== undefined) {
                    account.isActive = dto.isActive;
                }
                if (dto.accessScope !== undefined) {
                    account.accessScope = dto.accessScope;
                }
                if (dto.department !== undefined) {
                    user.departmentId =
                        await this.resolveDepartmentId(dto.department, manager);
                }
                await accountRepo.save(account);
                await profileRepo.save(profile);
                await userRepo.save(user);
                // Update employee data only if an employee
                // record already exists.
                const employees = await manager.query(`
              SELECT id
              FROM core.employees
              WHERE user_id = $1
              `, [id]);
                if (employees.length) {
                    await manager.query(`
              UPDATE core.employees
              SET
                employee_code = COALESCE($2, employee_code),
                start_date = COALESCE($3, start_date),
                employment_type = COALESCE($4, employment_type),
                updated_at = NOW()
              WHERE user_id = $1
              `, [
                        id,
                        dto.employeeCode ?? null,
                        dto.startDate ?? null,
                        dto.employmentType ?? null,
                    ]);
                }
            });
        }
        catch (err) {
            (0, db_error_util_1.rethrowEmployeeCodeOrDbError)(err);
            throw err;
        }
        return this.findOne(id);
    }
    // --------------------------------------------------
    // USER ROLE ASSIGNMENTS
    // --------------------------------------------------
    async findAllUserRoleAssignments() {
        return this.dataSource.query(`
      SELECT
        u.id AS user_id,
        a.username AS user_username,
        p.first_name,
        p.last_name,
        p.email AS user_email,
        array_agg(r.name ORDER BY r.name)
          FILTER (WHERE r.name IS NOT NULL) AS roles
      FROM core.users u
      LEFT JOIN core.user_accounts a
        ON a.user_id = u.id
      LEFT JOIN core.user_profiles p
        ON p.user_id = u.id
      LEFT JOIN core.user_roles ur
        ON ur.user_id = u.id
      LEFT JOIN core.roles r
        ON r.id = ur.role_id
      GROUP BY
        u.id,
        a.username,
        p.first_name,
        p.last_name,
        p.email
      ORDER BY p.first_name, p.last_name
    `);
    }
    async findRoleIdsForUser(userId) {
        const rows = await this.dataSource.query(`
        SELECT role_id
        FROM core.user_roles
        WHERE user_id = $1
        `, [userId]);
        return rows.map((row) => row.role_id);
    }
    // --------------------------------------------------
    // PERMISSION SAFETY CHECK
    // --------------------------------------------------
    async countOtherActiveUsersWithSettingsUpdate(excludeUserId) {
        const rows = await this.dataSource.query(`
        SELECT COUNT(DISTINCT u.id)::int AS count
        FROM core.users u
        JOIN core.user_accounts a
          ON a.user_id = u.id
        JOIN core.user_roles ur
          ON ur.user_id = u.id
        JOIN core.role_permissions rp
          ON rp.role_id = ur.role_id
        JOIN core.permissions p
          ON p.id = rp.permission_id
         AND p.code = $1
        WHERE a.is_active = true
          AND u.id != $2
        `, [
            SETTINGS_UPDATE_CODE,
            excludeUserId,
        ]);
        return rows[0]?.count ?? 0;
    }
    async roleIdsGrantSettingsUpdate(roleIds) {
        if (!roleIds.length)
            return false;
        const rows = await this.dataSource.query(`
        SELECT COUNT(*)::int AS count
        FROM core.role_permissions rp
        JOIN core.permissions p
          ON p.id = rp.permission_id
         AND p.code = $1
        WHERE rp.role_id = ANY($2::uuid[])
        `, [
            SETTINGS_UPDATE_CODE,
            roleIds,
        ]);
        return (rows[0]?.count ?? 0) > 0;
    }
    async replaceUserRoles(userId, roleIds, assignedBy) {
        const user = await this.findOne(userId);
        if (!user) {
            throw new common_1.NotFoundException(`User ${userId} not found`);
        }
        // claude_prompt.txt ("update the backend code so it matches this
        // schema"): isActive moved to core.user_accounts.
        const [account] = await this.dataSource.query(`SELECT is_active FROM core.user_accounts WHERE user_id = $1`, [userId]);
        if (account?.is_active) {
            const grantsSettingsUpdate = await this.roleIdsGrantSettingsUpdate(roleIds);
            if (!grantsSettingsUpdate) {
                const remaining = await this.countOtherActiveUsersWithSettingsUpdate(userId);
                if (remaining === 0) {
                    const profile = await this.dataSource.query(`
              SELECT first_name, last_name, email
              FROM core.user_profiles
              WHERE user_id = $1
              `, [userId]);
                    const displayName = profile.length
                        ? [
                            profile[0].first_name,
                            profile[0].last_name,
                        ]
                            .filter(Boolean)
                            .join(' ') ||
                            profile[0].email ||
                            userId
                        : userId;
                    throw new common_1.ConflictException(`Removing every settings.update-granting role from ${displayName} would leave zero active users able to manage roles and permissions`);
                }
            }
        }
        const queryRunner = this.dataSource.createQueryRunner();
        await queryRunner.connect();
        await queryRunner.startTransaction();
        try {
            const existing = await queryRunner.query(`
          SELECT role_id
          FROM core.user_roles
          WHERE user_id = $1
          `, [userId]);
            const existingIds = new Set(existing.map((row) => row.role_id));
            const newIds = new Set(roleIds);
            const toRemove = [...existingIds].filter((id) => !newIds.has(id));
            const toAdd = [...newIds].filter((id) => !existingIds.has(id));
            if (toRemove.length) {
                await queryRunner.query(`
          DELETE FROM core.user_roles
          WHERE user_id = $1
            AND role_id = ANY($2::uuid[])
          `, [userId, toRemove]);
            }
            if (toAdd.length) {
                const values = toAdd
                    .map((_, index) => `($1, $${index + 2}, $${toAdd.length + 2})`)
                    .join(', ');
                await queryRunner.query(`
          INSERT INTO core.user_roles (
            user_id,
            role_id,
            assigned_by
          )
          VALUES ${values}
          `, [
                    userId,
                    ...toAdd,
                    assignedBy,
                ]);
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
    // --------------------------------------------------
    // PROFILE PHOTO
    // --------------------------------------------------
    async uploadPhoto(id, file) {
        await (0, profile_photo_util_1.uploadProfilePhoto)(this.dataSource, this.storageService, id, file);
        return this.findOne(id);
    }
    async removePhoto(id) {
        await (0, profile_photo_util_1.removeProfilePhoto)(this.dataSource, this.storageService, id);
        return this.findOne(id);
    }
    // --------------------------------------------------
    // DELETE USER
    // --------------------------------------------------
    async removeUser(id, currentUserId) {
        if (id === currentUserId) {
            throw new common_1.BadRequestException('You cannot delete your own account');
        }
        const target = await this.userRepository.findOne({
            where: { id },
        });
        if (!target) {
            throw new common_1.NotFoundException(`User ${id} not found`);
        }
        await this.dataSource.transaction(async (manager) => {
            await (0, user_deletion_util_1.deleteUserWithNoHistory)(manager, id);
        });
    }
};
exports.UserAccessService = UserAccessService;
exports.UserAccessService = UserAccessService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(user_entity_1.User)),
    __param(1, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.DataSource,
        storage_service_1.StorageService])
], UserAccessService);
