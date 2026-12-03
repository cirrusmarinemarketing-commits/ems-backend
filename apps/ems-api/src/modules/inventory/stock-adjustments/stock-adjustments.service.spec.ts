import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { StockAdjustmentsService } from './stock-adjustments.service';
import { AdjustmentStatus } from './entities/stock-adjustment.entity';

// [v227 -- Stock Adjustment Critical Defect Remediation, SA-1] This file
// covers the application-level guards StockAdjustmentsService already
// had (unchanged by SA-1's fix, which is purely a database-trigger
// correction) -- a plain fake repository/manager can assert these
// guards but cannot exercise the real Postgres trigger, so this is
// deliberately narrower than the SA-1 defect itself. See
// stock-adjustments.sa1-remediation.integration.spec.ts for the
// real-database trigger-level coverage this task's own Phase 3 requires
// ("do not claim trigger-level verification based only on mocked unit
// tests").
//
// [v229 update] Added the self-approval guard tests below -- the one new
// piece of application-level logic v229 introduced. createdBy is now
// part of every fixture adjustment, since the self-approval check reads
// it directly.
function makeService(options: { adjustment: { id: string; status: AdjustmentStatus; createdBy?: string } | null; saveError?: unknown }) {
  const saved: unknown[] = [];
  const repo = {
    findOne: async () => options.adjustment,
    save: async (entity: unknown) => {
      if (options.saveError) throw options.saveError;
      saved.push(entity);
      return entity;
    },
  };
  const dataSource = {
    getRepository: () => repo,
  } as never;
  const requestExpiryService = { expireStaleRequests: async () => {} } as never;
  const service = new StockAdjustmentsService(dataSource, requestExpiryService);
  return { service, saved };
}

test('approveAdjustment() rejects a non-pending adjustment without touching the database', async () => {
  const { service, saved } = makeService({ adjustment: { id: 'adj-1', status: AdjustmentStatus.APPROVED, createdBy: 'creator-1' } });
  await assert.rejects(() => service.approveAdjustment('adj-1', 'reviewer-1'), BadRequestException);
  assert.equal(saved.length, 0);
});

test('rejectAdjustment() rejects a non-pending adjustment without touching the database', async () => {
  const { service, saved } = makeService({ adjustment: { id: 'adj-1', status: AdjustmentStatus.REJECTED, createdBy: 'creator-1' } });
  await assert.rejects(() => service.rejectAdjustment('adj-1', 'reviewer-1'), BadRequestException);
  assert.equal(saved.length, 0);
});

test('approveAdjustment() throws NotFoundException for a missing adjustment', async () => {
  const { service } = makeService({ adjustment: null });
  await assert.rejects(() => service.approveAdjustment('missing', 'user-1'), NotFoundException);
});

test('rejectAdjustment() throws NotFoundException for a missing adjustment', async () => {
  const { service } = makeService({ adjustment: null });
  await assert.rejects(() => service.rejectAdjustment('missing', 'user-1'), NotFoundException);
});

test('approveAdjustment() on a pending adjustment, reviewed by someone other than its creator, sets status/reviewedBy/reviewedAt and saves once', async () => {
  const { service, saved } = makeService({ adjustment: { id: 'adj-1', status: AdjustmentStatus.PENDING, createdBy: 'creator-1' } });
  const result = await service.approveAdjustment('adj-1', 'reviewer-1');
  assert.equal(result.status, AdjustmentStatus.APPROVED);
  assert.equal(result.reviewedBy, 'reviewer-1');
  assert.ok(result.reviewedAt instanceof Date);
  assert.equal(saved.length, 1);
});

// [v229 -- Complete Stock Adjustment Authorization and Lifecycle
// Security Remediation], Section 4: the self-approval guard itself,
// isolated from the real database (see the integration spec for the
// real-DB version of this same scenario, including confirming no
// mutation occurred).
test('approveAdjustment() rejects self-approval with a stable error code, before saving anything', async () => {
  const { service, saved } = makeService({ adjustment: { id: 'adj-1', status: AdjustmentStatus.PENDING, createdBy: 'same-user' } });
  await assert.rejects(
    () => service.approveAdjustment('adj-1', 'same-user'),
    (error: unknown) => {
      assert.ok(error instanceof ForbiddenException);
      assert.equal((error.getResponse() as { errorCode?: string }).errorCode, 'STOCK_ADJUSTMENT_SELF_APPROVAL_FORBIDDEN');
      return true;
    },
  );
  assert.equal(saved.length, 0);
});

test('rejectAdjustment() does NOT block self-rejection -- a creator may withdraw their own pending adjustment', async () => {
  const { service, saved } = makeService({ adjustment: { id: 'adj-1', status: AdjustmentStatus.PENDING, createdBy: 'same-user' } });
  const result = await service.rejectAdjustment('adj-1', 'same-user');
  assert.equal(result.status, AdjustmentStatus.REJECTED);
  assert.equal(saved.length, 1);
});
