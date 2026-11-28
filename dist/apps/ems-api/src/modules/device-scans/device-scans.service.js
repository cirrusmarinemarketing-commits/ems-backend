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
exports.DeviceScansService = exports.FingerprintIdentityRejectedError = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const attendance_window_entity_1 = require("./entities/attendance-window.entity");
const device_scan_entity_1 = require("./entities/device-scan.entity");
const team_member_entity_1 = require("../team-members/entities/team-member.entity");
const device_scan_rules_1 = require("./device-scan-rules");
const bangkok_time_util_1 = require("../../common/bangkok-time.util");
function toWindowDefs(windows) {
    return windows.map((w) => ({
        code: w.code,
        kind: w.kind,
        fromMinutes: (0, device_scan_rules_1.timeStringToMinutes)(w.fromTime),
        untilMinutes: (0, device_scan_rules_1.timeStringToMinutes)(w.untilTime),
        referenceMinutes: w.referenceTime === null ? null : (0, device_scan_rules_1.timeStringToMinutes)(w.referenceTime),
        graceMinutes: w.graceMinutes ?? 0,
    }));
}
function isUniqueViolation(err) {
    const code = err?.code ??
        err?.driverError?.code;
    return code === "23505";
}
// claude_prompt.txt (Phase 1.3 -- Reject Unmatched Fingerprint Scans Before
// Persistence): thrown by processIncomingScan for both rejection kinds
// ('inactive_employee', 'unmatched_employee_code') -- a distinct, typed
// signal so DeviceReceiverService's single catch block can log a
// structured rejection without mislabeling a genuine persistence/DB error
// as one (requirement §3's own "do not swallow genuine database or
// persistence errors as identity rejections"). Diagnostic fields
// (deviceId/machineNo/deviceUserCode/scannedAt) are deliberately NOT
// duplicated onto this error -- the receiver already has `decoded` in
// scope at the one place it logs, so there is nothing to carry twice.
class FingerprintIdentityRejectedError extends Error {
    constructor(reasonCode, message) {
        super(message);
        this.reasonCode = reasonCode;
        this.name = "FingerprintIdentityRejectedError";
    }
}
exports.FingerprintIdentityRejectedError = FingerprintIdentityRejectedError;
function toDeviceUserMapShape(row) {
    return {
        id: row.user_id,
        deviceUserCode: String(row.employee_code),
        teamMemberId: row.user_id,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}
let DeviceScansService = class DeviceScansService {
    constructor(windowRepo, scanRepo, teamMemberRepo, dataSource) {
        this.windowRepo = windowRepo;
        this.scanRepo = scanRepo;
        this.teamMemberRepo = teamMemberRepo;
        this.dataSource = dataSource;
    }
    async findAllWindows() {
        return this.windowRepo.find({ order: { sortOrder: "ASC" } });
    }
    async updateWindow(id, dto) {
        const window = await this.windowRepo.findOne({ where: { id } });
        if (!window)
            throw new common_1.NotFoundException(`AttendanceWindow ${id} not found`);
        Object.assign(window, dto);
        return this.windowRepo.save(window);
    }
    async findAllDeviceUserMap() {
        const rows = await this.dataSource.query(`
      SELECT user_id, employee_code, created_at, updated_at
      FROM core.employees
      WHERE employee_code IS NOT NULL
      ORDER BY employee_code ASC
      `);
        return rows.map(toDeviceUserMapShape);
    }
    // claude_prompt.txt (Phase 1.1 -- Align Admin Device User Mapping with
    // Employee Code; Phase 2.1 -- Reject Device Mapping When Employee Record
    // Does Not Exist): `teamMemberId` (the DTO/API field, unchanged) is still
    // resolved against the TeamMember repository first -- it is core.users.id
    // (confirmed: TeamMember maps to core.users, not a separate table), used
    // here only to confirm the target person exists, never as the table the
    // employee_code itself is written to. The employee_code write always
    // targets core.employees, resolved via its own user_id -> core.users.id
    // relationship. [Phase 2.1] This operation never creates a core.employees
    // row -- an Admin assigning a device code is not an HR action that should
    // be able to silently originate a new Employee record; if the Employee
    // record does not exist yet (even though the User does), the operation
    // is rejected so that Employee creation stays with the existing, explicit
    // User Management flow (UserAccessService.createUser/updateUser) that
    // already owns it.
    async assignDeviceUserMap(deviceUserCode, teamMemberId) {
        const target = await this.teamMemberRepo.findOne({
            where: { id: teamMemberId },
        });
        if (!target)
            throw new common_1.NotFoundException(`Team member ${teamMemberId} not found`);
        const existing = await this.dataSource.query(`SELECT id FROM core.employees WHERE user_id = $1`, [teamMemberId]);
        if (!existing.length) {
            throw new common_1.NotFoundException(`No Employee record exists for team member ${teamMemberId}; create the Employee record first before assigning a device user code.`);
        }
        const employeeCode = Number(deviceUserCode);
        try {
            await this.dataSource.query(`UPDATE core.employees SET employee_code = $1, updated_at = NOW() WHERE user_id = $2`, [employeeCode, teamMemberId]);
        }
        catch (err) {
            if (!isUniqueViolation(err))
                throw err;
            throw new common_1.ConflictException("This employee code is already used by another employee");
        }
        const [row] = await this.dataSource.query(`SELECT user_id, employee_code, created_at, updated_at FROM core.employees WHERE user_id = $1`, [teamMemberId]);
        return toDeviceUserMapShape(row);
    }
    async unassignDeviceUserMap(deviceUserCode) {
        const existing = await this.dataSource.query(`SELECT id FROM core.employees WHERE employee_code = $1`, [Number(deviceUserCode)]);
        if (!existing.length)
            throw new common_1.NotFoundException(`No device_user_map row for device user code ${deviceUserCode}`);
        await this.dataSource.query(`UPDATE core.employees SET employee_code = NULL, updated_at = NOW() WHERE employee_code = $1`, [Number(deviceUserCode)]);
    }
    // [Technician two-layer check-in flow audit/fix] claude_prompt.txt:
    // "Check-in: allowed only if the technician has a device_scans row for
    // today (work_date, Bangkok time) with user_id = that technician,
    // window_code = 'morning_in' and counted = true." Used by
    // WorkSessionService.checkIn() to replace the old
    // ClockAttendanceService.isCurrentlyClockedInToday gate. Reuses
    // toBangkokDateKey (the same work-date helper this module's own
    // scan-processing already keys off of) rather than duplicating
    // Bangkok-day logic.
    async hasCountedScanToday(teamMemberId, windowCode) {
        const workDate = (0, bangkok_time_util_1.toBangkokDateKey)(new Date());
        const found = await this.scanRepo.findOne({
            where: { teamMemberId, workDate, windowCode, counted: true },
        });
        return !!found;
    }
    async findScans(query) {
        const page = query.page ?? 1;
        const limit = query.limit ?? 50;
        const where = {};
        if (query.from && query.to)
            where.workDate = (0, typeorm_2.Between)(query.from, query.to);
        else if (query.from)
            where.workDate = (0, typeorm_2.Between)(query.from, query.from);
        if (query.deviceUserCode)
            where.deviceUserCode = query.deviceUserCode;
        if (query.teamMemberId)
            where.teamMemberId = query.teamMemberId;
        if (query.counted !== undefined)
            where.counted = query.counted;
        if (query.flag)
            where.flag = query.flag;
        const [data, total] = await this.scanRepo.findAndCount({
            where,
            order: { scannedAt: "DESC" },
            skip: (page - 1) * limit,
            take: limit,
        });
        return { data, total, page, limit };
    }
    // claude_prompt.txt (Phase 1 -- Attendance Identity Refactoring): resolves
    // core.employees.employee_code -> core.employees.user_id -> core.users.id.
    // core.employees has no TypeORM entity in this codebase (confirmed by
    // inspection -- UserAccessService/DepartmentsService both already read/
    // write it via raw SQL, not an entity; this matches that existing
    // convention rather than introducing a new entity class for one lookup).
    //
    // claude_prompt.txt (Phase 1.2 -- Reject Inactive Users): an unmatched
    // code (kind: 'unmatched') and a code matched to an INACTIVE user
    // (kind: 'inactive') must be distinguishable, per that round's own
    // "Important" rules -- an inactive match must be rejected outright, not
    // silently treated as an ordinary unmatched scan. The task's own example
    // query (`... INNER JOIN core.users u ON ... AND u.is_active = true`)
    // cannot make that distinction by itself: a non-existent employee_code
    // and an existing-but-inactive one both produce zero rows under that
    // exact filter. Smallest safe fix: the same single query, still an INNER
    // JOIN (so a row can only come back for a real, existing core.users row
    // -- core.employees.user_id is NOT NULL with its own FK, confirmed in the
    // v53 verification, so this can never return a dangling match), just
    // without baking `is_active` into the WHERE clause -- it's selected
    // instead, and the three-way branch happens in TypeScript. Still exactly
    // one round trip, same transaction manager as before.
    async matchUserIdByEmployeeCode(manager, deviceUserCode) {
        // claude_prompt.txt ("update the backend code so it matches this
        // schema"): is_active moved from core.users to core.user_accounts.
        const rows = await manager.query(`
      SELECT e.user_id, a.is_active
      FROM core.employees e
      INNER JOIN core.user_accounts a ON a.user_id = e.user_id
      WHERE e.employee_code = $1
      LIMIT 1
      `, [deviceUserCode]);
        if (!rows.length)
            return { kind: "unmatched" };
        if (!rows[0].is_active)
            return { kind: "inactive" };
        return { kind: "matched", userId: rows[0].user_id };
    }
    async processIncomingScan(decoded) {
        return this.dataSource.transaction(async (manager) => {
            const scanRepo = manager.withRepository(this.scanRepo);
            const windowRepo = manager.withRepository(this.windowRepo);
            const windows = await windowRepo.find();
            const windowDefs = toWindowDefs(windows);
            const workDate = (0, device_scan_rules_1.computeWorkDate)(decoded.scannedAt, windowDefs);
            const matched = (0, device_scan_rules_1.findWindow)(windowDefs, decoded.scannedAt);
            const deviceUserCode = String(decoded.deviceUserCode);
            const match = await this.matchUserIdByEmployeeCode(manager, decoded.deviceUserCode);
            // Determine whether this scan can enter Attendance processing.
            const identityReason = match.kind === "unmatched"
                ? "unmatched_employee_code"
                : match.kind === "inactive"
                    ? "inactive_employee"
                    : null;
            // Unmatched and inactive scans are retained for audit,
            // but must never participate in Attendance calculations.
            const isIdentityRejected = identityReason !== null;
            const entity = scanRepo.create({
                deviceId: decoded.deviceId,
                machineNo: decoded.machineNo,
                deviceUserCode,
                teamMemberId: match.kind === "matched" ? match.userId : null,
                scannedAt: decoded.scannedAt,
                receivedAt: new Date(),
                workDate,
                windowCode: isIdentityRejected ? null : (matched?.code ?? null),
                counted: false,
                notCountedReason: isIdentityRejected
                    ? identityReason
                    : matched
                        ? null
                        : "outside_window",
                flag: null,
                lateMinutes: null,
                earlyLeaveMinutes: null,
                source: "fingerprint",
            });
            let saved;
            try {
                saved = await scanRepo.save(entity);
            }
            catch (err) {
                if (!isUniqueViolation(err))
                    throw err;
                const existing = await scanRepo.findOne({
                    where: {
                        deviceId: decoded.deviceId,
                        deviceUserCode,
                        scannedAt: decoded.scannedAt,
                    },
                });
                if (!existing)
                    throw err;
                return existing;
            }
            // Identity-rejected scans stop here.
            // They are persisted, but excluded from Attendance processing.
            if (isIdentityRejected) {
                const final = await scanRepo.findOne({
                    where: { id: saved.id },
                });
                if (!final) {
                    throw new common_1.ConflictException(`DeviceScan ${saved.id} vanished during its own processing transaction`);
                }
                return final;
            }
            // From this point onward, identity is guaranteed to be matched.
            if (match.kind !== "matched") {
                throw new common_1.ConflictException("Unexpected identity state during Attendance processing");
            }
            const userId = match.userId;
            if (matched) {
                const group = await scanRepo.find({
                    where: {
                        deviceUserCode,
                        workDate,
                        windowCode: matched.code,
                        teamMemberId: userId,
                    },
                });
                const recomputed = (0, device_scan_rules_1.recomputeGroupCounted)(group.map((g) => ({
                    id: g.id,
                    scannedAt: g.scannedAt,
                })));
                for (const r of recomputed) {
                    const row = group.find((g) => g.id === r.id);
                    const lateMinutes = r.counted
                        ? (0, device_scan_rules_1.computeLateMinutes)(matched, row.scannedAt)
                        : null;
                    const earlyLeaveMinutes = r.counted
                        ? (0, device_scan_rules_1.computeEarlyLeaveMinutes)(matched, row.scannedAt)
                        : null;
                    await scanRepo.update(r.id, {
                        counted: r.counted,
                        notCountedReason: r.reason,
                        lateMinutes,
                        earlyLeaveMinutes,
                    });
                }
            }
            const dayRows = await scanRepo.find({
                where: {
                    deviceUserCode,
                    workDate,
                    teamMemberId: userId,
                },
            });
            const flags = (0, device_scan_rules_1.computeFlagForWorkDate)(dayRows.map((r) => ({
                id: r.id,
                scannedAt: r.scannedAt,
                windowKind: windowDefs.find((w) => w.code === r.windowCode)?.kind ?? null,
            })));
            for (const f of flags) {
                await scanRepo.update(f.id, { flag: f.flag });
            }
            const final = await scanRepo.findOne({
                where: { id: saved.id },
            });
            if (!final) {
                throw new common_1.ConflictException(`DeviceScan ${saved.id} vanished during its own processing transaction`);
            }
            return final;
        });
    }
    async recalculateWorkDateRange(from, to) {
        return this.dataSource.transaction(async (manager) => {
            const scanRepo = manager.withRepository(this.scanRepo);
            const windows = await manager.withRepository(this.windowRepo).find();
            const windowDefs = toWindowDefs(windows);
            const rows = await scanRepo
                .createQueryBuilder("scan")
                .where("scan.workDate BETWEEN :from AND :to", { from, to })
                .andWhere("scan.teamMemberId IS NOT NULL")
                .getMany();
            const matchedByRowId = new Map(rows.map((row) => [row.id, (0, device_scan_rules_1.findWindow)(windowDefs, row.scannedAt)]));
            for (const row of rows) {
                const matched = matchedByRowId.get(row.id) ?? null;
                await scanRepo.update(row.id, {
                    windowCode: matched?.code ?? null,
                    notCountedReason: matched ? null : "outside_window",
                });
            }
            const groups = new Map();
            for (const row of rows) {
                const matched = matchedByRowId.get(row.id);
                if (!matched)
                    continue;
                const key = `${row.deviceUserCode}|${row.workDate}|${matched.code}`;
                const group = groups.get(key) ?? [];
                group.push(row);
                groups.set(key, group);
            }
            for (const group of groups.values()) {
                const matched = matchedByRowId.get(group[0].id);
                const recomputed = (0, device_scan_rules_1.recomputeGroupCounted)(group.map((g) => ({ id: g.id, scannedAt: g.scannedAt })));
                for (const r of recomputed) {
                    const row = group.find((g) => g.id === r.id);
                    const lateMinutes = r.counted
                        ? (0, device_scan_rules_1.computeLateMinutes)(matched, row.scannedAt)
                        : null;
                    const earlyLeaveMinutes = r.counted
                        ? (0, device_scan_rules_1.computeEarlyLeaveMinutes)(matched, row.scannedAt)
                        : null;
                    await scanRepo.update(r.id, {
                        counted: r.counted,
                        notCountedReason: r.reason,
                        lateMinutes,
                        earlyLeaveMinutes,
                    });
                }
            }
            const days = new Map();
            for (const row of rows) {
                const key = `${row.deviceUserCode}|${row.workDate}`;
                const day = days.get(key) ?? [];
                day.push(row);
                days.set(key, day);
            }
            for (const day of days.values()) {
                const flags = (0, device_scan_rules_1.computeFlagForWorkDate)(day.map((r) => ({
                    id: r.id,
                    scannedAt: r.scannedAt,
                    windowKind: matchedByRowId.get(r.id)?.kind ?? null,
                })));
                for (const f of flags) {
                    await scanRepo.update(f.id, { flag: f.flag });
                }
            }
            return { scansRecalculated: rows.length };
        });
    }
};
exports.DeviceScansService = DeviceScansService;
exports.DeviceScansService = DeviceScansService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(attendance_window_entity_1.AttendanceWindow)),
    __param(1, (0, typeorm_1.InjectRepository)(device_scan_entity_1.DeviceScan)),
    __param(2, (0, typeorm_1.InjectRepository)(team_member_entity_1.TeamMember)),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.DataSource])
], DeviceScansService);
