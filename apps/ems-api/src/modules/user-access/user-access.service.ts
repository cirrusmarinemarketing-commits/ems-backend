
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  InjectRepository,
  InjectDataSource,
} from '@nestjs/typeorm';

import {
  DataSource,
  EntityManager,
  Repository,
} from 'typeorm';

import { User } from './entities/user.entity';
import { UserAccount } from './entities/user-account.entity';
import { UserProfile } from './entities/user-profile.entity';

import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

import { hashPassword } from '../../common/password.util';
import { rethrowDbError, rethrowEmployeeCodeOrDbError } from '../../common/db-error.util';
import { deleteUserWithNoHistory } from '../../common/user-deletion.util';
import { attachIsTechnician } from '../../common/attach-is-technician.util';
import {
  removeProfilePhoto,
  uploadProfilePhoto,
} from '../../common/profile-photo.util';

import { StorageService } from '../storage/storage.service';
import { linkUnmatchedScansForEmployeeCode } from '../device-scans/link-unmatched-scans';

const SETTINGS_UPDATE_CODE = 'settings.update';

@Injectable()
export class UserAccessService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    @InjectDataSource()
    private readonly dataSource: DataSource,

    private readonly storageService: StorageService,
  ) {}

  // --------------------------------------------------
  // USER QUERIES
  // --------------------------------------------------

  // claude_prompt.txt ("update the backend code so it matches this
  // schema"): isActive/accessScope moved to core.user_accounts -- the User
  // entity no longer carries them as real columns, so every read path
  // merges them back in from there to keep the existing API response
  // shape unchanged.
  private async attachAccountFields(users: User[]): Promise<User[]> {
    if (users.length === 0) return users;

    const accounts: { user_id: string; is_active: boolean; access_scope: string | null }[] =
      await this.dataSource.query(
        `SELECT user_id, is_active, access_scope FROM core.user_accounts WHERE user_id = ANY($1::uuid[])`,
        [users.map((u) => u.id)],
      );

    const byId = new Map(accounts.map((a) => [a.user_id, a]));

    for (const user of users) {
      const account = byId.get(user.id);
      user.isActive = account?.is_active ?? false;
      user.accessScope = account?.access_scope ?? null;
    }

    return users;
  }

  async findAllUsers(): Promise<User[]> {
    const rows = await this.userRepository.find({
      order: { createdAt: 'DESC' },
    });

    const withTechnician = await attachIsTechnician(
      this.dataSource.manager,
      rows,
    );

    return this.attachAccountFields(withTechnician);
  }

  async findOne(id: string): Promise<User | null> {
    const row = await this.userRepository.findOne({
      where: { id },
    });

    if (!row) return null;

    const [result] = await attachIsTechnician(
      this.dataSource.manager,
      [row],
    );

    await this.attachAccountFields([result]);

    return result;
  }

  // Detailed user information for User Management
  async findUserDetails(id: string) {
    const user = await this.findOne(id);

    if (!user) {
      throw new NotFoundException(
        `User ${id} not found`,
      );
    }

    const rows = await this.dataSource.query(
      `
      SELECT
        u.id,
        u.company_id AS "companyId",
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
        p.nickname,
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
      `,
      [id],
    );

    if (!rows.length) {
      throw new NotFoundException(
        `User ${id} not found`,
      );
    }

    return {
      ...rows[0],
      isTechnician: (
        user as User & { isTechnician: boolean }
      ).isTechnician,
    };
  }

  async findByEmail(email: string): Promise<User | null> {
    const rows: { user_id: string }[] =
      await this.dataSource.query(
        `
        SELECT user_id
        FROM core.user_profiles
        WHERE lower(email) = lower($1)
        LIMIT 1
        `,
        [email],
      );

    if (!rows.length) return null;

    return this.userRepository.findOne({
      where: { id: rows[0].user_id },
    });
  }

  private async assertEmailAvailable(
    email: string,
    excludeId?: string,
    manager?: EntityManager,
  ): Promise<void> {
    const runner = manager ?? this.dataSource;

    const rows: { user_id: string }[] =
      await runner.query(
        `
        SELECT user_id
        FROM core.user_profiles
        WHERE lower(email) = lower($1)
          AND ($2::uuid IS NULL OR user_id != $2)
        LIMIT 1
        `,
        [email, excludeId ?? null],
      );

    if (rows.length) {
      throw new ConflictException(
        `Email ${email} is already used by another user`,
      );
    }
  }

  private async assertUsernameAvailable(
    username: string,
    excludeId?: string,
    manager?: EntityManager,
  ): Promise<void> {
    const runner = manager ?? this.dataSource;

    const rows: { user_id: string }[] =
      await runner.query(
        `
        SELECT user_id
        FROM core.user_accounts
        WHERE lower(username) = lower($1)
          AND ($2::uuid IS NULL OR user_id != $2)
        LIMIT 1
        `,
        [username, excludeId ?? null],
      );

    if (rows.length) {
      throw new ConflictException(
        `Username ${username} is already taken`,
      );
    }
  }

  // --------------------------------------------------
  // DEPARTMENT / COMPANY
  // --------------------------------------------------

  private async resolveDepartmentId(
    department: string | undefined,
    manager: EntityManager,
  ): Promise<string | null> {
    if (!department) return null;

    const rows: { id: string }[] =
      await manager.query(
        `
        SELECT id
        FROM core.departments
        WHERE is_active = true
          AND (
            lower(name) = lower($1)
            OR lower(code) = lower($1)
          )
        LIMIT 1
        `,
        [department],
      );

    if (!rows.length) {
      throw new BadRequestException(
        `Department "${department}" does not exist or is inactive`,
      );
    }

    return rows[0].id;
  }

  // [Company/department/role rules, claude_prompt.txt] Fetches a
  // department by its real id (the new `departmentId` field) and returns
  // its own companyId, needed to validate "the department belongs to the
  // company" and to derive a department member's companyId server-side.
  private async resolveDepartmentById(
    departmentId: string,
    manager: EntityManager,
  ): Promise<{ id: string; name: string; companyId: string }> {
    const rows: { id: string; name: string; company_id: string }[] =
      await manager.query(
        `
        SELECT id, name, company_id
        FROM core.departments
        WHERE id = $1
          AND is_active = true
        LIMIT 1
        `,
        [departmentId],
      );

    if (!rows.length) {
      throw new BadRequestException(
        `Department ${departmentId} does not exist or is inactive`,
      );
    }

    return { id: rows[0].id, name: rows[0].name, companyId: rows[0].company_id };
  }

  // Unifies the two department-lookup paths (new `departmentId`, legacy
  // `department` name/code) into one shape, carrying the department's own
  // companyId along with it -- `null` means no department at all (a
  // system account).
  private async resolveDepartmentForAccount(
    input: { departmentId?: string | null; department?: string },
    manager: EntityManager,
  ): Promise<{ id: string; companyId: string } | null> {
    if (input.departmentId) {
      return this.resolveDepartmentById(input.departmentId, manager);
    }

    if (input.department) {
      const id = await this.resolveDepartmentId(input.department, manager);
      if (!id) return null;
      const rows: { company_id: string }[] = await manager.query(
        `SELECT company_id FROM core.departments WHERE id = $1`,
        [id],
      );
      return { id, companyId: rows[0].company_id };
    }

    return null;
  }

  // [Company/department/role rules, claude_prompt.txt] "A user without a
  // department must be given company_id explicitly" -- existence check
  // only, so a bad id gets a clean 400 instead of a raw FK violation.
  private async assertCompanyExists(
    companyId: string,
    manager: EntityManager,
  ): Promise<void> {
    const rows: { id: string }[] = await manager.query(
      `SELECT id FROM core.companies WHERE id = $1`,
      [companyId],
    );

    if (!rows.length) {
      throw new BadRequestException(
        `Company ${companyId} does not exist`,
      );
    }
  }

  // [Company/department/role rules, claude_prompt.txt] Rules 2-4: an
  // account is either a department member (custom roles of that
  // department only) or a system account (system roles only) -- never
  // both. Mirrors the database's own mixing rule so a mismatch gets a
  // clear 400 here instead of a raw trigger exception.
  private assertRolesMatchAccountType(
    roles: {
      id: string;
      name: string;
      is_system_role: boolean;
      department_id: string | null;
    }[],
    departmentId: string | null,
  ): void {
    for (const role of roles) {
      if (departmentId) {
        if (role.is_system_role) {
          throw new BadRequestException(
            `Role "${role.name}" is a system role and cannot be assigned to a department member`,
          );
        }
        if (role.department_id !== departmentId) {
          throw new BadRequestException(
            `Role "${role.name}" does not belong to the selected department`,
          );
        }
      } else if (!role.is_system_role) {
        throw new BadRequestException(
          `Role "${role.name}" is a department role and cannot be assigned to a system account`,
        );
      }
    }
  }

  private async fetchRolesOrThrow(
    roleIds: string[],
    manager: EntityManager,
  ): Promise<
    {
      id: string;
      name: string;
      description: string | null;
      is_system_role: boolean;
      department_id: string | null;
    }[]
  > {
    const roles: {
      id: string;
      name: string;
      description: string | null;
      is_system_role: boolean;
      department_id: string | null;
    }[] = await manager.query(
      `
      SELECT id, name, description, is_system_role, department_id
      FROM core.roles
      WHERE id = ANY($1::uuid[])
      FOR SHARE
      `,
      [roleIds],
    );

    if (roles.length !== roleIds.length) {
      const foundIds = new Set(roles.map((role) => role.id));
      const missingRoleId = roleIds.find((id) => !foundIds.has(id));
      throw new BadRequestException(
        `Role ${missingRoleId} does not exist`,
      );
    }

    return roles;
  }

  // --------------------------------------------------
  // NAME HANDLING
  // --------------------------------------------------

  private splitName(name: string): {
    firstName: string;
    lastName: string | null;
  } {
    const parts = name.trim().split(/\s+/);

    return {
      firstName: parts[0] ?? '',
      lastName:
        parts.length > 1
          ? parts.slice(1).join(' ')
          : null,
    };
  }

  // --------------------------------------------------
  // CREATE USER
  // --------------------------------------------------

  async createUser(
    dto: CreateUserDto,
    currentUserId: string,
    manager?: EntityManager,
  ): Promise<User> {
    const execute = async (
      tx: EntityManager,
    ): Promise<User> => {
      await this.assertUsernameAvailable(
        dto.username,
        undefined,
        tx,
      );

      if (dto.email) {
        await this.assertEmailAvailable(
          dto.email,
          undefined,
          tx,
        );
      }

      if (dto.roleId && dto.roleIds !== undefined) {
        throw new BadRequestException(
          'Please use either roleId or roleIds, not both',
        );
      }

      // Support both legacy roleId and new roleIds.
      const selectedRoleIds = dto.roleIds !== undefined
        ? dto.roleIds
        : dto.roleId
          ? [dto.roleId]
          : [];

      // [Company/department/role rules, claude_prompt.txt] Rule 3: "An
      // account must always have at least one role: reject creation with
      // no roles."
      if (selectedRoleIds.length === 0) {
        throw new BadRequestException(
          'An account must have at least one role',
        );
      }

      const department = await this.resolveDepartmentForAccount(
        dto,
        tx,
      );

      const departmentId = department?.id ?? null;

      // Rule 1 + the database's own "company_id must be given explicitly
      // when there is no department" fact: a department member's company
      // is derived from the department; a system account must supply one.
      let companyId: string;

      if (department) {
        if (dto.companyId && dto.companyId !== department.companyId) {
          throw new BadRequestException(
            'The selected department does not belong to the selected company',
          );
        }
        companyId = department.companyId;
      } else {
        if (!dto.companyId) {
          throw new BadRequestException(
            'companyId is required for an account with no department',
          );
        }
        await this.assertCompanyExists(dto.companyId, tx);
        companyId = dto.companyId;
      }

      // Validate selected roles match the account's type (rules 2 + 4).
      const roles = await this.fetchRolesOrThrow(selectedRoleIds, tx);
      this.assertRolesMatchAccountType(roles, departmentId);

      const passwordHash = await hashPassword(
        dto.password,
      );

      const userRepo = tx.getRepository(User);

      const user = userRepo.create({
        companyId,
        departmentId,
      });

      const savedUser = await userRepo.save(user);

      // User Account
      // claude_prompt.txt ("update the backend code so it matches this
      // schema"): isActive/accessScope moved to core.user_accounts.
      await tx.getRepository(UserAccount).save({
        userId: savedUser.id,
        username: dto.username,
        passwordHash,
        externalSubject: null,
        isActive: dto.isActive ?? true,
        accessScope: dto.accessScope ?? null,
      });

      // User Profile
      const { firstName, lastName } =
        this.splitName(dto.name);

      await tx.getRepository(UserProfile).save({
        userId: savedUser.id,
        firstName,
        lastName,
        email: dto.email ?? null,
        phone: dto.phone ?? null,
        address: dto.address ?? null,
        city: dto.city ?? null,
        country: dto.country ?? null,
        // [Add Nickname to Existing User Profile Create/Update Workflow,
        // claude_prompt.txt] Omitted or explicit null both persist as
        // NULL, same `?? null` convention as every sibling field above --
        // no separate database operation, same UserProfile.save() call,
        // same transaction.
        nickname: dto.nickname ?? null,
      });

      // Employee record:
      // Create only when employment information is supplied.
      // [Complete Ship Repair Backend Requirements, Requirement 2 item 7]
      // hourlyCostRate joins this same condition -- same reasoning as
      // TeamMemberService.create()'s own identical change.
      const hasEmployeeData =
        dto.employeeCode !== undefined ||
        dto.employmentType !== undefined ||
        dto.startDate !== undefined ||
        dto.hourlyCostRate !== undefined;

      if (hasEmployeeData) {
        await tx.query(
          `
          INSERT INTO core.employees (
            id,
            user_id,
            employee_code,
            start_date,
            employment_type,
            employment_status,
            hourly_cost_rate,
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
            $5,
            NOW(),
            NOW()
          )
          `,
          [
            savedUser.id,
            dto.employeeCode ?? null,
            dto.startDate ?? null,
            dto.employmentType ?? null,
            dto.hourlyCostRate ?? null,
          ],
        );
      }

      // Assign all selected roles.
      // Assignment is part of the same transaction as user creation.
      if (selectedRoleIds.length > 0) {
        const values = selectedRoleIds
          .map(
            (_, index) =>
              `($1, $${index + 2}, $${selectedRoleIds.length + 2})`,
          )
          .join(', ');

        await tx.query(
          `
          INSERT INTO core.user_roles (
            user_id,
            role_id,
            assigned_by
          )
          VALUES ${values}
          `,
          [
            savedUser.id,
            ...selectedRoleIds,
            currentUserId,
          ],
        );
      }

      const [result] = await attachIsTechnician(
        tx,
        [savedUser],
      );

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

      return await this.dataSource.transaction(
        execute,
      );
    } catch (err) {
      rethrowEmployeeCodeOrDbError(err);
      throw err;
    }
  }

  // --------------------------------------------------
  // UPDATE USER
  // --------------------------------------------------

  async updateUser(
    id: string,
    dto: UpdateUserDto,
  ): Promise<User | null> {
    const user = await this.userRepository.findOne({
      where: { id },
    });

    if (!user) {
      throw new NotFoundException(
        `User ${id} not found`,
      );
    }

    try {
      await this.dataSource.transaction(
        async (manager) => {
          const accountRepo =
            manager.getRepository(UserAccount);

          const profileRepo =
            manager.getRepository(UserProfile);

          const userRepo =
            manager.getRepository(User);

          const account =
            await accountRepo.findOne({
              where: { userId: id },
            });

          const profile =
            await profileRepo.findOne({
              where: { userId: id },
            });

          if (!account || !profile) {
            throw new NotFoundException(
              'User account or profile not found',
            );
          }

          if (dto.username !== undefined) {
            await this.assertUsernameAvailable(
              dto.username,
              id,
              manager,
            );

            account.username = dto.username;
          }

          if (dto.password) {
            account.passwordHash =
              await hashPassword(dto.password);
            // Signs out every token issued before this password change.
            account.sessionsInvalidatedAt = new Date();
          }

          if (dto.email !== undefined) {
            if (dto.email) {
              await this.assertEmailAvailable(
                dto.email,
                id,
                manager,
              );
            }

            profile.email = dto.email || null;
          }

          // [Add Nickname to Existing User Profile Create/Update Workflow,
          // claude_prompt.txt] Omitted (undefined) -> this block does not
          // run at all, leaving the existing value untouched. Explicit
          // null -> `null || null` = null, clearing it. Non-empty string
          // -> stored as given. Empty string -> `'' || null` = null, the
          // same normalization email uses above (not phone/address/city/
          // country's plain pass-through, which would store '' literally).
          if (dto.nickname !== undefined) {
            profile.nickname = dto.nickname || null;
          }

          if (dto.name !== undefined) {
            const { firstName, lastName } =
              this.splitName(dto.name);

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

          // [Company/department/role rules, claude_prompt.txt] Rule 5:
          // "a system account changes company directly ... a department
          // member goes through the existing transfer flow." This PATCH
          // path only ever allows the former -- a department member's
          // company is derived from its department, so changing it here
          // directly would desync the two until the next transfer.
          if (dto.companyId !== undefined) {
            if (user.departmentId !== null) {
              throw new BadRequestException(
                "A department member's company can only be changed through the department transfer flow",
              );
            }

            await this.assertCompanyExists(dto.companyId, manager);
            user.companyId = dto.companyId;
          }

          if (dto.department !== undefined) {
            user.departmentId =
              await this.resolveDepartmentId(
                dto.department,
                manager,
              );
          }

          await accountRepo.save(account);
          await profileRepo.save(profile);
          await userRepo.save(user);

          // Update the employee record when there is one; when there is none, create it for a
          // department member if employee data was sent. A system account (no department) is not an
          // employee, so it is refused instead of silently ignored.
          const hasEmployeeData =
            dto.employeeCode !== undefined ||
            dto.employmentType !== undefined ||
            dto.startDate !== undefined ||
            dto.hourlyCostRate !== undefined;

          const employees: { id: string }[] =
            await manager.query(
              `
              SELECT id
              FROM core.employees
              WHERE user_id = $1
              `,
              [id],
            );

          if (employees.length) {
            // [Complete Ship Repair Backend Requirements, Requirement 2
            // item 7] hourly_cost_rate joins the same COALESCE pattern as
            // every other field here -- same existing "update, never
            // clear-via-null, through this particular route" behavior
            // this block already had before this round, unchanged.
            await manager.query(
              `
              UPDATE core.employees
              SET
                employee_code = COALESCE($2, employee_code),
                start_date = COALESCE($3, start_date),
                employment_type = COALESCE($4, employment_type),
                hourly_cost_rate = COALESCE($5, hourly_cost_rate),
                updated_at = NOW()
              WHERE user_id = $1
              `,
              [
                id,
                dto.employeeCode ?? null,
                dto.startDate ?? null,
                dto.employmentType ?? null,
                dto.hourlyCostRate ?? null,
              ],
            );
          } else if (hasEmployeeData) {
            if (user.departmentId === null) {
              throw new BadRequestException(
                'A system account is not an employee: employee data (employeeCode, employmentType, startDate, hourlyCostRate) cannot be saved for it. Convert it to a department member first.',
              );
            }

            await manager.query(
              `
              INSERT INTO core.employees (
                id, user_id, employee_code, start_date, employment_type,
                employment_status, hourly_cost_rate, created_at, updated_at
              )
              VALUES (gen_random_uuid(), $1, $2, $3, $4, 'active', $5, NOW(), NOW())
              `,
              [
                id,
                dto.employeeCode ?? null,
                dto.startDate ?? null,
                dto.employmentType ?? null,
                dto.hourlyCostRate ?? null,
              ],
            );
          }

          // Scans stored while this code had no owner are linked to the user and recomputed.
          if (dto.employeeCode !== undefined && dto.employeeCode !== null && hasEmployeeData) {
            await linkUnmatchedScansForEmployeeCode(manager, id, dto.employeeCode);
          }
        },
      );
    } catch (err) {
      rethrowEmployeeCodeOrDbError(err);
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
        p.nickname,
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
        p.nickname,
        p.email
      ORDER BY p.first_name, p.last_name
    `);
  }

  async findRoleIdsForUser(
    userId: string,
  ): Promise<string[]> {
    const rows: { role_id: string }[] =
      await this.dataSource.query(
        `
        SELECT role_id
        FROM core.user_roles
        WHERE user_id = $1
        `,
        [userId],
      );

    return rows.map((row) => row.role_id);
  }

  // --------------------------------------------------
  // PERMISSION SAFETY CHECK
  // --------------------------------------------------

  private async countOtherActiveUsersWithSettingsUpdate(
    excludeUserId: string,
  ): Promise<number> {
    const rows: { count: number }[] =
      await this.dataSource.query(
        `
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
        `,
        [
          SETTINGS_UPDATE_CODE,
          excludeUserId,
        ],
      );

    return rows[0]?.count ?? 0;
  }

  private async roleIdsGrantSettingsUpdate(
    roleIds: string[],
  ): Promise<boolean> {
    if (!roleIds.length) return false;

    const rows: { count: number }[] =
      await this.dataSource.query(
        `
        SELECT COUNT(*)::int AS count
        FROM core.role_permissions rp
        JOIN core.permissions p
          ON p.id = rp.permission_id
         AND p.code = $1
        WHERE rp.role_id = ANY($2::uuid[])
        `,
        [
          SETTINGS_UPDATE_CODE,
          roleIds,
        ],
      );

    return (rows[0]?.count ?? 0) > 0;
  }

  // [Company/department/role rules, claude_prompt.txt] Part 2: "the same
  // 'last holder of the capability to manage roles/permissions' survival
  // guard that replaceUserRoles already applies... reuse the existing
  // guard logic; do not duplicate it." Extracted verbatim from
  // `replaceUserRoles`'s own pre-existing check (same queries, same
  // message), so `convertToSystemAccount`/`convertToDepartmentMember`
  // below can call the exact same logic instead of a second copy of it.
  private async assertSurvivesSettingsUpdateGuard(
    userId: string,
    newRoleIds: string[],
  ): Promise<void> {
    // claude_prompt.txt ("update the backend code so it matches this
    // schema"): isActive moved to core.user_accounts.
    const [account]: { is_active: boolean }[] = await this.dataSource.query(
      `SELECT is_active FROM core.user_accounts WHERE user_id = $1`,
      [userId],
    );

    if (!account?.is_active) return;

    const grantsSettingsUpdate = await this.roleIdsGrantSettingsUpdate(
      newRoleIds,
    );

    if (grantsSettingsUpdate) return;

    const remaining = await this.countOtherActiveUsersWithSettingsUpdate(
      userId,
    );

    if (remaining > 0) return;

    const profile = await this.dataSource.query(
      `
      SELECT first_name, last_name, email
      FROM core.user_profiles
      WHERE user_id = $1
      `,
      [userId],
    );

    const displayName = profile.length
      ? [profile[0].first_name, profile[0].last_name]
          .filter(Boolean)
          .join(' ') ||
        profile[0].email ||
        userId
      : userId;

    throw new ConflictException(
      `Removing every settings.update-granting role from ${displayName} would leave zero active users able to manage roles and permissions`,
    );
  }

  async replaceUserRoles(
    userId: string,
    roleIds: string[],
    assignedBy: string,
  ): Promise<void> {
    const user = await this.findOne(userId);

    if (!user) {
      throw new NotFoundException(
        `User ${userId} not found`,
      );
    }

    // [Company/department/role rules, claude_prompt.txt] Rule 3: "reject
    // removing the last role." Rule 4: roles must match this account's
    // existing type (department member vs. system account) -- this path
    // does not change department/company, only the role set.
    if (roleIds.length === 0) {
      throw new BadRequestException(
        'An account must have at least one role',
      );
    }

    const rolesToAssign = await this.fetchRolesOrThrow(
      roleIds,
      this.dataSource.manager,
    );
    this.assertRolesMatchAccountType(
      rolesToAssign,
      user.departmentId,
    );

    await this.assertSurvivesSettingsUpdateGuard(userId, roleIds);

    const queryRunner =
      this.dataSource.createQueryRunner();

    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const existing: { role_id: string }[] =
        await queryRunner.query(
          `
          SELECT role_id
          FROM core.user_roles
          WHERE user_id = $1
          `,
          [userId],
        );

      const existingIds = new Set(
        existing.map((row) => row.role_id),
      );

      const newIds = new Set(roleIds);

      const toRemove = [...existingIds].filter(
        (id) => !newIds.has(id),
      );

      const toAdd = [...newIds].filter(
        (id) => !existingIds.has(id),
      );

      if (toRemove.length) {
        await queryRunner.query(
          `
          DELETE FROM core.user_roles
          WHERE user_id = $1
            AND role_id = ANY($2::uuid[])
          `,
          [userId, toRemove],
        );
      }

      if (toAdd.length) {
        const values = toAdd
          .map(
            (_, index) =>
              `($1, $${index + 2}, $${toAdd.length + 2})`,
          )
          .join(', ');

        await queryRunner.query(
          `
          INSERT INTO core.user_roles (
            user_id,
            role_id,
            assigned_by
          )
          VALUES ${values}
          `,
          [
            userId,
            ...toAdd,
            assignedBy,
          ],
        );
      }

      await queryRunner.commitTransaction();
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  // --------------------------------------------------
  // ACCOUNT TYPE CONVERSION
  // --------------------------------------------------
  //
  // [Company/department/role rules, claude_prompt.txt] Rule 6 (previous
  // round): "Changing account type is an explicit action." Neither
  // direction goes through core.transfer_user_department itself -- that
  // function still requires the user to already have a department (it
  // raises if not), and its own validation/role-replacement shape
  // doesn't fit a system<->department transition either. Part 3 (this
  // round): core.user_department_transfers now allows NULL on
  // from/to_department_id/name (as long as one side is set), so the
  // conversion CAN be recorded there -- mirrored by hand below, in the
  // same transaction as the conversion, rather than calling the SQL
  // function (which this case doesn't fit).

  // Snapshot shape matches core.transfer_user_department's own
  // `jsonb_build_object('id', r.id, 'name', r.name, 'description',
  // r.description)`, sorted by name, exactly.
  private roleSnapshot(
    roles: { id: string; name: string; description: string | null }[],
  ): { id: string; name: string; description: string | null }[] {
    return [...roles]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((r) => ({ id: r.id, name: r.name, description: r.description }));
  }

  // Mirrors core.transfer_user_department's own INSERT into
  // core.user_department_transfers field for field (same column order,
  // same NULLIF(BTRIM(note), '') normalization).
  private async recordAccountTypeConversion(
    manager: EntityManager,
    params: {
      userId: string;
      fromDepartmentId: string | null;
      fromDepartmentName: string | null;
      toDepartmentId: string | null;
      toDepartmentName: string | null;
      oldRoles: { id: string; name: string; description: string | null }[];
      newRoles: { id: string; name: string; description: string | null }[];
      transferredBy: string;
      note?: string | null;
    },
  ): Promise<void> {
    await manager.query(
      `
      INSERT INTO core.user_department_transfers (
        user_id,
        from_department_id,
        to_department_id,
        from_department_name,
        to_department_name,
        old_roles,
        new_roles,
        transferred_by,
        note
      )
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9)
      `,
      [
        params.userId,
        params.fromDepartmentId,
        params.toDepartmentId,
        params.fromDepartmentName,
        params.toDepartmentName,
        JSON.stringify(this.roleSnapshot(params.oldRoles)),
        JSON.stringify(this.roleSnapshot(params.newRoles)),
        params.transferredBy,
        params.note?.trim() || null,
      ],
    );
  }

  async convertToSystemAccount(
    userId: string,
    roleIds: string[],
    assignedBy: string,
    note?: string | null,
  ): Promise<void> {
    if (roleIds.length === 0) {
      throw new BadRequestException(
        'An account must have at least one role',
      );
    }

    try {
      await this.dataSource.transaction(async (manager) => {
        const [user]: { department_id: string | null }[] =
          await manager.query(
            `SELECT department_id FROM core.users WHERE id = $1 FOR UPDATE`,
            [userId],
          );

        if (!user) {
          throw new NotFoundException(`User ${userId} not found`);
        }

        if (user.department_id === null) {
          throw new BadRequestException(
            'This account is already a system account',
          );
        }

        const newRoles = await this.fetchRolesOrThrow(roleIds, manager);
        this.assertRolesMatchAccountType(newRoles, null);

        // [Company/department/role rules, claude_prompt.txt] Part 2:
        // "apply the same ... survival guard that replaceUserRoles
        // already applies." Checked against the role set this account
        // is about to end up with, same as every other call site.
        await this.assertSurvivesSettingsUpdateGuard(userId, roleIds);

        const [oldDepartment]: { name: string }[] = await manager.query(
          `SELECT name FROM core.departments WHERE id = $1`,
          [user.department_id],
        );

        const oldRoles: { id: string; name: string; description: string | null }[] =
          await manager.query(
            `
            SELECT r.id, r.name, r.description
            FROM core.user_roles ur
            JOIN core.roles r ON r.id = ur.role_id
            WHERE ur.user_id = $1
            `,
            [userId],
          );

        // Removes all department roles (rule 6, previous round).
        await manager.query(
          `DELETE FROM core.user_roles WHERE user_id = $1`,
          [userId],
        );

        await manager.query(
          `UPDATE core.users SET department_id = NULL WHERE id = $1`,
          [userId],
        );

        const values = roleIds
          .map((_, index) => `($1, $${index + 2}, $${roleIds.length + 2})`)
          .join(', ');

        await manager.query(
          `INSERT INTO core.user_roles (user_id, role_id, assigned_by) VALUES ${values}`,
          [userId, ...roleIds, assignedBy],
        );

        await this.recordAccountTypeConversion(manager, {
          userId,
          fromDepartmentId: user.department_id,
          fromDepartmentName: oldDepartment?.name ?? null,
          toDepartmentId: null,
          toDepartmentName: null,
          oldRoles,
          newRoles,
          transferredBy: assignedBy,
          note,
        });
      });
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async convertToDepartmentMember(
    userId: string,
    departmentId: string,
    roleIds: string[],
    assignedBy: string,
    note?: string | null,
  ): Promise<void> {
    if (roleIds.length === 0) {
      throw new BadRequestException(
        'An account must have at least one role',
      );
    }

    try {
      await this.dataSource.transaction(async (manager) => {
        const [user]: { department_id: string | null; company_id: string }[] =
          await manager.query(
            `SELECT department_id, company_id FROM core.users WHERE id = $1 FOR UPDATE`,
            [userId],
          );

        if (!user) {
          throw new NotFoundException(`User ${userId} not found`);
        }

        if (user.department_id !== null) {
          throw new BadRequestException(
            'This account is already a department member',
          );
        }

        const department = await this.resolveDepartmentById(
          departmentId,
          manager,
        );

        if (department.companyId !== user.company_id) {
          throw new BadRequestException(
            'The selected department belongs to a different company',
          );
        }

        const newRoles = await this.fetchRolesOrThrow(roleIds, manager);
        this.assertRolesMatchAccountType(newRoles, department.id);

        // [Company/department/role rules, claude_prompt.txt] Part 2 --
        // same guard, same reasoning as convertToSystemAccount above.
        await this.assertSurvivesSettingsUpdateGuard(userId, roleIds);

        const oldRoles: { id: string; name: string; description: string | null }[] =
          await manager.query(
            `
            SELECT r.id, r.name, r.description
            FROM core.user_roles ur
            JOIN core.roles r ON r.id = ur.role_id
            WHERE ur.user_id = $1
            `,
            [userId],
          );

        // Removes all system roles (rule 6, previous round).
        await manager.query(
          `DELETE FROM core.user_roles WHERE user_id = $1`,
          [userId],
        );

        await manager.query(
          `UPDATE core.users SET department_id = $2 WHERE id = $1`,
          [userId, department.id],
        );

        const values = roleIds
          .map((_, index) => `($1, $${index + 2}, $${roleIds.length + 2})`)
          .join(', ');

        await manager.query(
          `INSERT INTO core.user_roles (user_id, role_id, assigned_by) VALUES ${values}`,
          [userId, ...roleIds, assignedBy],
        );

        await this.recordAccountTypeConversion(manager, {
          userId,
          fromDepartmentId: null,
          fromDepartmentName: null,
          toDepartmentId: department.id,
          toDepartmentName: department.name,
          oldRoles,
          newRoles,
          transferredBy: assignedBy,
          note,
        });
      });
    } catch (err) {
      rethrowDbError(err);
    }
  }

  // --------------------------------------------------
  // PROFILE PHOTO
  // --------------------------------------------------

  async uploadPhoto(
    id: string,
    file: {
      buffer: Buffer;
      originalname?: string;
      mimetype: string;
    },
  ): Promise<User> {
    await uploadProfilePhoto(
      this.dataSource,
      this.storageService,
      id,
      file,
    );

    return this.findOne(id) as Promise<User>;
  }

  async removePhoto(id: string): Promise<User> {
    await removeProfilePhoto(
      this.dataSource,
      this.storageService,
      id,
    );

    return this.findOne(id) as Promise<User>;
  }

  // --------------------------------------------------
  // DELETE USER
  // --------------------------------------------------

  async removeUser(
    id: string,
    currentUserId: string,
  ): Promise<void> {
    if (id === currentUserId) {
      throw new BadRequestException(
        'You cannot delete your own account',
      );
    }

    const target = await this.userRepository.findOne({
      where: { id },
    });

    if (!target) {
      throw new NotFoundException(
        `User ${id} not found`,
      );
    }

    await this.dataSource.transaction(
      async (manager: EntityManager) => {
        await deleteUserWithNoHistory(
          manager,
          id,
        );
      },
    );
  }
}
