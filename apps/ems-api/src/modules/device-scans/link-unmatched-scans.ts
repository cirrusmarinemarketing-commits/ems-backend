import { EntityManager, IsNull } from 'typeorm';
import { AttendanceWindow } from './entities/attendance-window.entity';
import { DeviceScan } from './entities/device-scan.entity';
import {
  computeEarlyLeaveMinutes,
  computeFlagForWorkDate,
  computeLateMinutes,
  findWindow,
  recomputeGroupCounted,
} from './device-scan-rules';
import { toWindowDefs } from './device-scans.service';

// Scans received while an employee code belonged to nobody are stored unlinked (user_id NULL, window NULL,
// not counted, reason 'unmatched_employee_code'). Once the code is given to a user, this links those scans
// to that user and recomputes them exactly as DeviceScansService.processIncomingScan would have at arrival:
// window, counted / not counted, late and early-leave minutes, and the day flag. Scans rejected because
// their user was inactive are not touched. Runs inside the caller's transaction (`manager`).
export async function linkUnmatchedScansForEmployeeCode(
  manager: EntityManager,
  userId: string,
  employeeCode: number,
): Promise<{ linked: number }> {
  const scanRepo = manager.getRepository(DeviceScan);
  const deviceUserCode = String(employeeCode);

  const unmatched = await scanRepo.find({
    where: { deviceUserCode, userId: IsNull(), notCountedReason: 'unmatched_employee_code' },
  });
  if (!unmatched.length) return { linked: 0 };

  const windowDefs = toWindowDefs(await manager.getRepository(AttendanceWindow).find());

  for (const row of unmatched) {
    const matched = findWindow(windowDefs, row.scannedAt);
    await scanRepo.update(row.id, {
      userId,
      windowCode: matched?.code ?? null,
      notCountedReason: matched ? null : 'outside_window',
    });
  }

  const touched = await scanRepo.find({ where: { deviceUserCode, userId } });
  const workDates = new Set(unmatched.map((r) => r.workDate));

  const groups = new Map<string, DeviceScan[]>();
  for (const row of touched) {
    if (!workDates.has(row.workDate) || !row.windowCode) continue;
    const key = `${row.workDate}|${row.windowCode}`;
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    const window = windowDefs.find((w) => w.code === group[0].windowCode)!;
    const recomputed = recomputeGroupCounted(group.map((g) => ({ id: g.id, scannedAt: g.scannedAt })));
    for (const r of recomputed) {
      const row = group.find((g) => g.id === r.id)!;
      await scanRepo.update(r.id, {
        counted: r.counted,
        notCountedReason: r.reason,
        lateMinutes: r.counted ? computeLateMinutes(window, row.scannedAt) : null,
        earlyLeaveMinutes: r.counted ? computeEarlyLeaveMinutes(window, row.scannedAt) : null,
      });
    }
  }

  for (const workDate of workDates) {
    const dayRows = touched.filter((r) => r.workDate === workDate);
    const flags = computeFlagForWorkDate(
      dayRows.map((r) => ({
        id: r.id,
        scannedAt: r.scannedAt,
        windowKind: windowDefs.find((w) => w.code === r.windowCode)?.kind ?? null,
      })),
    );
    for (const f of flags) {
      await scanRepo.update(f.id, { flag: f.flag });
    }
  }

  return { linked: unmatched.length };
}
