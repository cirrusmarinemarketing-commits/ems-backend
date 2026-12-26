import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { TeamMember } from './entities/team-member.entity';
import { UserAccount } from '../user-access/entities/user-account.entity';
import { UserProfile } from '../user-access/entities/user-profile.entity';
import { CreateTeamMemberDto } from './dto/create-team-member.dto';
import { UpdateTeamMemberDto } from './dto/update-team-member.dto';
import { rethrowEmployeeCodeOrDbError } from '../../common/db-error.util';
import { hashPassword } from '../../common/password.util';
import { deleteUserWithNoHistory } from '../../common/user-deletion.util';
import { attachIsTechnician } from '../../common/attach-is-technician.util';
import { removeProfilePhoto, uploadProfilePhoto } from '../../common/profile-photo.util';
import { StorageService } from '../storage/storage.service';

// [Adapt ems-backend to the new core.users schema, claude_prompt.txt] "A
// team member" used to mean a core.users row with is_employee = true --
// that distinction is gone. Every method here now operates over ALL of
// core.users (decision 2/7): this module and UserAccessModule are two API
// surfaces over the exact same universe of rows, differing only in path
// and (slightly) in which fields their own DTOs/entities expose, per
// decision 7's "same person fields" on both.
@Injectable()
export class TeamMemberService {
  constructor(
    @InjectRepository(TeamMember)
    private readonly teamMemberRepository: Repository<TeamMember>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly storageService: StorageService,
  ) {}

  // claude_prompt.txt ("update the backend code so it matches this
  // schema"): core.users was split further -- username/isActive/
  // accessScope/externalSubject now live on core.user_accounts, email/
  // phone/address/city/country on core.user_profiles, employeeCode/
  // startDate/employmentType on core.employees (no TypeORM entity, same
  // existing raw-SQL convention as UserAccessService/device-scans), and
  // department is now a name resolved from departmentId via
  // core.departments (core.users.department, the old text column, is
  // gone). This composes all of that back onto the plain fields
  // TeamMember.entity.ts still declares, in one batched join query, so
  // every existing caller's response shape (toJSON()) is unchanged.
  private async composeTeamMembers(rows: TeamMember[]): Promise<TeamMember[]> {
    if (rows.length === 0) return rows;

    const details: {
      id: string;
      department: string | null;
      username: string | null;
      is_active: boolean | null;
      access_scope: string | null;
      external_subject: string | null;
      email: string | null;
      nickname: string | null;
      phone: string | null;
      address: string | null;
      city: string | null;
      country: string | null;
      employee_code: string | null;
      start_date: string | null;
      employment_type: string | null;
      hourly_cost_rate: string | null;
    }[] = await this.dataSource.query(
      `
      SELECT
        u.id,
        d.name AS department,
        a.username,
        a.is_active,
        a.access_scope,
        a.external_subject,
        p.email,
        p.nickname,
        p.phone,
        p.address,
        p.city,
        p.country,
        e.employee_code,
        e.start_date,
        e.employment_type,
        e.hourly_cost_rate
      FROM core.users u
      LEFT JOIN core.departments d ON d.id = u.department_id
      LEFT JOIN core.user_accounts a ON a.user_id = u.id
      LEFT JOIN core.user_profiles p ON p.user_id = u.id
      LEFT JOIN core.employees e ON e.user_id = u.id
      WHERE u.id = ANY($1::uuid[])
      `,
      [rows.map((r) => r.id)],
    );

    const byId = new Map(details.map((d) => [d.id, d]));

    for (const row of rows) {
      const d = byId.get(row.id);
      row.department = d?.department ?? null;
      row.username = d?.username ?? '';
      row.isActive = d?.is_active ?? false;
      row.accessScope = d?.access_scope ?? null;
      row.externalSubject = d?.external_subject ?? null;
      row.email = d?.email ?? null;
      row.nickname = d?.nickname ?? null;
      row.phone = d?.phone ?? null;
      row.address = d?.address ?? null;
      row.city = d?.city ?? null;
      row.country = d?.country ?? null;
      row.employeeCode = d?.employee_code == null ? null : Number(d.employee_code);
      row.startDate = d?.start_date ?? null;
      row.employmentType = d?.employment_type ?? null;
      // [Complete Ship Repair Backend Requirements, Requirement 2] "Ensure
      // each team member receives the rate belonging to the correct
      // employee identity" -- this join is already keyed by `e.user_id =
      // u.id` (one core.employees row per core.users row, enforced by
      // core.employees' own UNIQUE(user_id)), so there is no ambiguity to
      // resolve here: `d` IS this exact person's own employee row, or
      // nothing at all if they have no core.employees row yet.
      row.hourlyCostRate = d?.hourly_cost_rate == null ? null : Number(d.hourly_cost_rate);
    }

    return rows;
  }

  async findAll(): Promise<TeamMember[]> {
    const rows = await this.teamMemberRepository.find({ order: { createdAt: 'DESC' } });
    const composed = await this.composeTeamMembers(rows);
    return attachIsTechnician(this.dataSource.manager, composed);
  }

  async findOne(id: string): Promise<TeamMember | null> {
    const row = await this.teamMemberRepository.findOne({ where: { id } });
    if (!row) return null;
    await this.composeTeamMembers([row]);
    const [withTechnician] = await attachIsTechnician(this.dataSource.manager, [row]);
    return withTechnician;
  }

  // [v17] Resolves "which employee is the currently authenticated user."
  // [Adapt ems-backend to the new core.users schema] Every row is a person
  // now, so this is the same lookup as findOne -- kept as its own named
  // method since the ~25 "me" call sites elsewhere (attendance, clock,
  // technician-reports, work-orders, work-assignments, work-sessions,
  // job-parts, working-schedules, payroll) call it by this name and only
  // ever use the returned object's `.id`, unaffected by this change.
  findByUserId(userId: string): Promise<TeamMember | null> {
    return this.findOne(userId);
  }

  // [hr.team_members merge, Stage 4] idx_users_email_lower is the real
  // DB-level guarantee across the whole table -- this is the friendly
  // pre-check.
  // claude_prompt.txt ("update the backend code so it matches this
  // schema"): email moved to core.user_profiles.
  private async assertEmailAvailable(email: string | undefined, excludeId?: string): Promise<void> {
    if (!email) return;
    const rows: { user_id: string }[] = await this.dataSource.query(
      `SELECT user_id FROM core.user_profiles WHERE lower(email) = lower($1)`,
      [email],
    );
    const conflict = rows.find((r) => r.user_id !== excludeId);
    if (conflict) {
      throw new ConflictException(`email ${email} is already used by another user (${conflict.user_id})`);
    }
  }

  // [Adapt ems-backend to the new core.users schema] idx_users_username_lower
  // is the real DB-level guarantee (case-insensitive) -- this is the
  // friendly pre-check, same shape as assertEmailAvailable. The DB
  // constraint (caught by rethrowEmployeeCodeOrDbError) is the actual
  // enforcement; this just avoids attempting a write that's certain to
  // fail when the conflict is cheap to detect up front.
  // claude_prompt.txt ("update the backend code so it matches this
  // schema"): username moved to core.user_accounts.
  private async assertUsernameAvailable(username: string, excludeId?: string): Promise<void> {
    const rows: { user_id: string }[] = await this.dataSource.query(
      `SELECT user_id FROM core.user_accounts WHERE lower(username) = lower($1)`,
      [username],
    );
    const conflict = rows.find((r) => r.user_id !== excludeId);
    if (conflict) {
      throw new ConflictException(`username ${username} is already taken`);
    }
  }

  // claude_prompt.txt ("update the backend code so it matches this
  // schema"): core.users.department (text) no longer exists -- department
  // is now only department_id, resolved from a name/code the same way
  // UserAccessService.resolveDepartmentId already does (duplicated, not
  // shared, matching this file's existing duplication of
  // assertEmailAvailable/assertUsernameAvailable against UserAccessService's
  // own copies).
  private async resolveDepartmentId(department: string | undefined, manager: EntityManager): Promise<string | null> {
    if (!department) return null;

    const rows: { id: string }[] = await manager.query(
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
      throw new BadRequestException(`Department "${department}" does not exist or is inactive`);
    }

    return rows[0].id;
  }

  // [Adapt ems-backend to the new core.users schema] Massively simplified
  // from the old case-1/case-2/case-3 branching (new login / existing
  // login / no login) -- there is nothing left to branch on. Every create
  // is a brand-new core.users row with real credentials, full stop.
  async create(dto: CreateTeamMemberDto, currentUserId: string): Promise<TeamMember> {
    await this.assertEmailAvailable(dto.email);
    await this.assertUsernameAvailable(dto.username);

    return this.dataSource.transaction(async (manager) => {
      const teamMemberRepo = manager.getRepository(TeamMember);

      // Checked before any write: the role must exist, so a bad roleId
      // never leaves a dangling person behind (the whole transaction
      // rolls back on the throw regardless, but failing fast here means
      // we never even attempt the write).
      if (dto.roleId) {
        const [role] = await manager.query(`SELECT id FROM core.roles WHERE id = $1`, [dto.roleId]);
        if (!role) {
          throw new BadRequestException(`Role ${dto.roleId} does not exist`);
        }
      }

      // claude_prompt.txt ("update the backend code so it matches this
      // schema"): department is now department_id (resolved here), and
      // every field below except name/departmentId now lives on
      // core.user_accounts/core.user_profiles/core.employees -- written
      // via those tables directly, same pattern as
      // UserAccessService.createUser().
      const departmentId = await this.resolveDepartmentId(dto.department, manager);
      const passwordHash = await hashPassword(dto.password);
      const newRow = teamMemberRepo.create({
        name: dto.name,
        departmentId,
      });

      let id: string;
      try {
        const saved = await teamMemberRepo.save(newRow);
        id = saved.id;

        await manager.getRepository(UserAccount).save({
          userId: id,
          username: dto.username,
          passwordHash,
          externalSubject: null,
          isActive: true,
          accessScope: dto.accessScope ?? null,
        });

        await manager.getRepository(UserProfile).save({
          userId: id,
          email: dto.email ?? null,
          phone: dto.phone ?? null,
          address: dto.address ?? null,
          city: dto.city ?? null,
          country: dto.country ?? null,
        });

        // Employee record: create only when employment information is
        // supplied (same condition as UserAccessService.createUser()).
        // [Complete Ship Repair Backend Requirements, Requirement 2]
        // hourlyCostRate joins this same condition -- a person created
        // with ONLY a rate and nothing else still needs a core.employees
        // row to hold it.
        const hasEmployeeData =
          dto.employeeCode !== undefined ||
          dto.employmentType !== undefined ||
          dto.startDate !== undefined ||
          dto.hourlyCostRate !== undefined;

        if (hasEmployeeData) {
          await manager.query(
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
            [id, dto.employeeCode ?? null, dto.startDate ?? null, dto.employmentType ?? null, dto.hourlyCostRate ?? null],
          );
        }
      } catch (err) {
        rethrowEmployeeCodeOrDbError(err);
      }

      // [Employee CRUD closure] One core.user_roles row, same transaction
      // as the person itself.
      if (dto.roleId) {
        await manager.query(`INSERT INTO core.user_roles (user_id, role_id, assigned_by) VALUES ($1, $2, $3)`, [
          id,
          dto.roleId,
          currentUserId,
        ]);
      }

      const result = await teamMemberRepo.findOne({ where: { id } });
      if (!result) throw new NotFoundException(`Person ${id} not found after create`);
      await this.composeTeamMembers([result]);
      const [withTechnician] = await attachIsTechnician(manager, [result]);
      return withTechnician;
    });
  }

  // [Adapt ems-backend to the new core.users schema] No more newUserAccount/
  // userId/"detach login" -- there is no separate login to attach, relink,
  // or detach any more (decision 4). `username` can change (409 on
  // duplicate, same mechanism as employeeCode). `password`, when given,
  // is rehashed; when omitted, the current hash is left untouched (the DTO
  // simply has no `password` key in that case -- nothing to spread over
  // it).
  // claude_prompt.txt ("update the backend code so it matches this
  // schema"): the old flat `teamMemberRepo.update({id}, patch)` can no
  // longer work -- the fields in `patch` now live across core.users,
  // core.user_accounts, core.user_profiles and core.employees. Each is
  // written to its own table now, same tables/entities
  // UserAccessService.updateUser() already uses, guarded by the same
  // "account/profile must already exist" check it uses (every person is
  // created with both, via create() above).
  async update(id: string, dto: UpdateTeamMemberDto): Promise<TeamMember | null> {
    await this.assertEmailAvailable(dto.email, id);
    if (dto.username) await this.assertUsernameAvailable(dto.username, id);

    try {
      await this.dataSource.transaction(async (manager) => {
        const teamMemberRepo = manager.getRepository(TeamMember);
        const accountRepo = manager.getRepository(UserAccount);
        const profileRepo = manager.getRepository(UserProfile);

        const target = await teamMemberRepo.findOne({ where: { id } });
        if (!target) {
          throw new NotFoundException(`Person ${id} not found`);
        }

        const account = await accountRepo.findOne({ where: { userId: id } });
        const profile = await profileRepo.findOne({ where: { userId: id } });

        if (!account || !profile) {
          throw new NotFoundException('Person account or profile not found');
        }

        if (dto.name !== undefined) {
          target.name = dto.name;
        }

        if (dto.department !== undefined) {
          target.departmentId = await this.resolveDepartmentId(dto.department, manager);
        }

        await teamMemberRepo.save(target);

        if (dto.username !== undefined) {
          account.username = dto.username;
        }

        if (dto.password) {
          account.passwordHash = await hashPassword(dto.password);
          // Signs out every token issued before this password change.
          account.sessionsInvalidatedAt = new Date();
        }

        if (dto.isActive !== undefined) {
          account.isActive = dto.isActive;
        }

        if (dto.accessScope !== undefined) {
          account.accessScope = dto.accessScope;
        }

        await accountRepo.save(account);

        if (dto.email !== undefined) {
          profile.email = dto.email || null;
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

        await profileRepo.save(profile);

        // Update employee data only if an employee record already
        // exists -- same precondition as UserAccessService.updateUser().
        // Explicit `undefined` checks (not COALESCE) so an explicit
        // `employeeCode: null` actually clears it, matching this
        // method's existing, tested clear-via-null behavior.
        // [Complete Ship Repair Backend Requirements, Requirement 2]
        // hourlyCostRate joins this same condition/precondition --
        // consistent with employeeCode/startDate/employmentType
        // immediately above, a rate can only be set through this route
        // once a core.employees row already exists (same "update, never
        // create, here" limitation this block already had before this
        // round; unchanged, not introduced by this task).
        if (
          dto.employeeCode !== undefined ||
          dto.startDate !== undefined ||
          dto.employmentType !== undefined ||
          dto.hourlyCostRate !== undefined
        ) {
          const employees: {
            employee_code: string | null;
            start_date: string | null;
            employment_type: string | null;
            hourly_cost_rate: string | null;
          }[] = await manager.query(
            `SELECT employee_code, start_date, employment_type, hourly_cost_rate FROM core.employees WHERE user_id = $1`,
            [id],
          );

          if (employees.length) {
            const current = employees[0];
            await manager.query(
              `
              UPDATE core.employees
              SET
                employee_code = $2,
                start_date = $3,
                employment_type = $4,
                hourly_cost_rate = $5,
                updated_at = NOW()
              WHERE user_id = $1
              `,
              [
                id,
                dto.employeeCode !== undefined ? dto.employeeCode : current.employee_code,
                dto.startDate !== undefined ? dto.startDate : current.start_date,
                dto.employmentType !== undefined ? dto.employmentType : current.employment_type,
                dto.hourlyCostRate !== undefined ? dto.hourlyCostRate : current.hourly_cost_rate,
              ],
            );
          }
        }
      });
    } catch (err) {
      rethrowEmployeeCodeOrDbError(err);
    }

    return this.findOne(id);
  }

  // [Restore access_scope, make it editable, add profile photo upload,
  // claude_prompt.txt] Thin wrapper over the shared util (decision 3's
  // "one shared service") -- UserAccessService.uploadPhoto below calls the
  // identical function, not a duplicate.
  async uploadPhoto(id: string, file: { buffer: Buffer; originalname?: string; mimetype: string }): Promise<TeamMember> {
    await uploadProfilePhoto(this.dataSource, this.storageService, id, file);
    return this.findOne(id) as Promise<TeamMember>;
  }

  async removePhoto(id: string): Promise<TeamMember> {
    await removeProfilePhoto(this.dataSource, this.storageService, id);
    return this.findOne(id) as Promise<TeamMember>;
  }

  // [Employee CRUD closure; extracted in "Complete the merged people page"]
  // Hard-deletes a core.users row only when the person has no "history" --
  // see common/user-deletion.util.ts's own comment for the pg_constraint
  // discovery and the own-row exclusions. [Adapt ems-backend to the new
  // core.users schema] No more "is this an employee" gate -- every person
  // is eligible, same rule as UserAccessService.removeUser now uses.
  async remove(id: string, currentUserId: string): Promise<void> {
    if (id === currentUserId) {
      throw new BadRequestException('You cannot delete your own account');
    }

    const target = await this.teamMemberRepository.findOne({ where: { id } });
    if (!target) {
      throw new NotFoundException(`Person ${id} not found`);
    }

    await this.dataSource.transaction(async (manager: EntityManager) => {
      await deleteUserWithNoHistory(manager, id);
    });
  }
}
