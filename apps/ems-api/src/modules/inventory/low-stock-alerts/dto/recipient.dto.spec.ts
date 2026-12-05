import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate } from 'class-validator';
import { CreateLowStockAlertRecipientDto } from './create-recipient.dto';
import { UpdateLowStockAlertRecipientDto } from './update-recipient.dto';
import { UpdateLowStockAlertSettingsDto } from './update-settings.dto';
import { LowStockAlertIntervalUnit } from '../entities/low-stock-alert-settings.entity';

test('CreateLowStockAlertRecipientDto: a valid email is accepted', async () => {
  const dto = Object.assign(new CreateLowStockAlertRecipientDto(), { email: 'ops@cirrusmarine.com' });
  const errors = await validate(dto);
  assert.equal(errors.length, 0);
});

test('CreateLowStockAlertRecipientDto: an invalid email is rejected', async () => {
  const dto = Object.assign(new CreateLowStockAlertRecipientDto(), { email: 'not-an-email' });
  const errors = await validate(dto);
  assert.ok(errors.length > 0);
  assert.ok(errors.some((e) => e.property === 'email'));
});

test('CreateLowStockAlertRecipientDto: isActive is optional', async () => {
  const dto = Object.assign(new CreateLowStockAlertRecipientDto(), { email: 'ops@cirrusmarine.com' });
  const errors = await validate(dto);
  assert.equal(errors.length, 0);
});

test('UpdateLowStockAlertRecipientDto: an empty update is valid', async () => {
  const dto = Object.assign(new UpdateLowStockAlertRecipientDto(), {});
  const errors = await validate(dto);
  assert.equal(errors.length, 0);
});

test('UpdateLowStockAlertRecipientDto: an invalid email is rejected', async () => {
  const dto = Object.assign(new UpdateLowStockAlertRecipientDto(), { email: 'nope' });
  const errors = await validate(dto);
  assert.ok(errors.length > 0);
});

test('UpdateLowStockAlertSettingsDto: a valid interval is accepted', async () => {
  const dto = Object.assign(new UpdateLowStockAlertSettingsDto(), { intervalValue: 15, intervalUnit: LowStockAlertIntervalUnit.MINUTE });
  const errors = await validate(dto);
  assert.equal(errors.length, 0);
});

test('UpdateLowStockAlertSettingsDto: a zero or negative interval value is rejected', async () => {
  const dto = Object.assign(new UpdateLowStockAlertSettingsDto(), { intervalValue: 0 });
  const errors = await validate(dto);
  assert.ok(errors.length > 0);
});

test('UpdateLowStockAlertSettingsDto: an unsupported interval unit is rejected', async () => {
  const dto = Object.assign(new UpdateLowStockAlertSettingsDto(), { intervalUnit: 'week' });
  const errors = await validate(dto);
  assert.ok(errors.length > 0);
});

// claude_prompt.txt ("v235-R4 -- Thailand Timezone Consistency Fix"):
// the system timezone is permanently Asia/Bangkok and is not
// user-configurable -- these tests verify the new `timezone` field on
// this DTO explicitly rejects any other value, with an unambiguous
// message, rather than either silently accepting it or only being
// caught incidentally by the global ValidationPipe's whitelist.

test('UpdateLowStockAlertSettingsDto: omitting timezone entirely remains valid (existing callers must not regress)', async () => {
  const dto = Object.assign(new UpdateLowStockAlertSettingsDto(), { isEnabled: true });
  const errors = await validate(dto);
  assert.equal(errors.length, 0);
});

test('UpdateLowStockAlertSettingsDto: timezone explicitly set to the fixed Asia/Bangkok value is accepted (harmless no-op)', async () => {
  const dto = Object.assign(new UpdateLowStockAlertSettingsDto(), { timezone: 'Asia/Bangkok' });
  const errors = await validate(dto);
  assert.equal(errors.length, 0);
});

test('UpdateLowStockAlertSettingsDto: any other timezone value is rejected with an unambiguous message', async () => {
  const dto = Object.assign(new UpdateLowStockAlertSettingsDto(), { timezone: 'America/New_York' });
  const errors = await validate(dto);
  assert.ok(errors.length > 0);
  assert.ok(errors.some((e) => e.property === 'timezone'));
  const messages = errors.find((e) => e.property === 'timezone')!.constraints!;
  assert.ok(Object.values(messages).some((m) => m.includes('fixed to Asia/Bangkok')));
});

test('UpdateLowStockAlertSettingsDto: an empty-string or UTC timezone value is rejected the same way', async () => {
  for (const bad of ['UTC', '', 'asia/bangkok']) {
    const dto = Object.assign(new UpdateLowStockAlertSettingsDto(), { timezone: bad });
    const errors = await validate(dto);
    assert.ok(errors.length > 0, `expected "${bad}" to be rejected`);
  }
});
