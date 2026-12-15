import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateClientDto } from './create-client.dto';

// claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
// Requirement 4.1: "Add DTO validation to POST /crm/clients... name must
// be validated as required [and non-empty]; email must be validated when
// provided, using appropriate email validation." No test file existed for
// this DTO before this task. `plainToInstance` (not a bare
// `Object.assign(new CreateClientDto(), ...)`) is used deliberately, so
// the DTO's own `@Transform(emptyToNull)` decorators actually run --
// exercising the exact same transform+validate pipeline the real global
// ValidationPipe (`transform: true`, confirmed in main.ts) applies to a
// real request body, not a shortcut that would bypass it.

function makeValid(): Record<string, unknown> {
  return { name: 'Acme Shipping Co' };
}

test('valid input: name alone passes with no errors', async () => {
  const dto = plainToInstance(CreateClientDto, makeValid());
  const errors = await validate(dto);
  assert.deepEqual(errors, []);
});

test('valid input: name plus a well-formed email passes with no errors', async () => {
  const dto = plainToInstance(CreateClientDto, { ...makeValid(), email: 'contact@acme-shipping.com' });
  const errors = await validate(dto);
  assert.deepEqual(errors, []);
});

test('missing name is rejected', async () => {
  const dto = plainToInstance(CreateClientDto, {});
  const errors = await validate(dto);
  assert.ok(errors.some((e) => e.property === 'name'));
});

test('empty name ("") is rejected -- the confirmed gap this task closes (plain @IsString() alone accepts an empty string)', async () => {
  const dto = plainToInstance(CreateClientDto, { name: '' });
  const errors = await validate(dto);
  assert.ok(errors.some((e) => e.property === 'name'), 'an empty string must fail @IsNotEmpty(), not silently pass @IsString() alone');
});

test('a non-string name is rejected', async () => {
  const dto = plainToInstance(CreateClientDto, { name: 12345 });
  const errors = await validate(dto);
  assert.ok(errors.some((e) => e.property === 'name'));
});

test('an invalid email is rejected', async () => {
  const dto = plainToInstance(CreateClientDto, { ...makeValid(), email: 'not-an-email' });
  const errors = await validate(dto);
  assert.ok(errors.some((e) => e.property === 'email'));
});

test('omitted optional email is valid -- email is still genuinely optional', async () => {
  const dto = plainToInstance(CreateClientDto, makeValid());
  const errors = await validate(dto);
  assert.deepEqual(errors, []);
  assert.equal(dto.email, undefined);
});

test("an empty-string email becomes null (this DTO's established optional-field convention) and is still valid, not rejected", async () => {
  const dto = plainToInstance(CreateClientDto, { ...makeValid(), email: '' });
  const errors = await validate(dto);
  assert.deepEqual(errors, []);
  assert.equal(dto.email, null, 'the emptyToNull transform must still run for email exactly as it does for every other optional field on this DTO');
});
