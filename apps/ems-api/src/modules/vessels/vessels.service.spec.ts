import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'crypto';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { VesselsService } from './vessels.service';
import { Vessel } from './entities/vessel.entity';
import { CreateVesselDto } from './dto/create-vessel.dto';
import { UpdateVesselDto } from './dto/update-vessel.dto';

// claude_prompt.txt ("Backend Fix -- Work Order Legacy Column Mapping &
// Vessel Abbreviation DTO"), Issue 2. No vessels spec file existed before
// this round -- this is a new file, not an edit of an existing one.
//
// Two kinds of regression covered, matching the two symptoms the task
// describes:
//   1. The reported "ValidationPipe 400": apps/ems-api/src/main.ts's
//      global ValidationPipe uses { whitelist: true, forbidNonWhitelisted:
//      true, transform: true } -- reproduced directly here via class-
//      validator's own `validate(instance, { whitelist, forbidNonWhitelisted })`
//      option (the same option NestJS's ValidationPipe passes through
//      internally), through `plainToInstance()` first so a request body
//      that sent `vesselAbbreviation` goes through the exact same
//      plain-object -> class-instance step the real pipe performs. This
//      is lighter than spinning up a full Nest app (the only other
//      precedent for exercising a real ValidationPipe in this codebase,
//      low-stock-alerts-http.integration.spec.ts) while still proving the
//      actual regression, not a stand-in for it.
//   2. Persistence: VesselsService.create()/update() against a plain,
//      Map-backed fake Repository -- this repo's own established
//      "plain fakes, no mocking library" convention (suppliers.service.
//      spec.ts and others), scoped to the small slice of the Repository
//      surface VesselsService actually calls (find/findOne/create/save/
//      update/delete).

function createDto(fields: Record<string, unknown> = {}): CreateVesselDto {
  return plainToInstance(CreateVesselDto, { name: 'M/V Test', ...fields });
}

function updateDto(fields: Record<string, unknown> = {}): UpdateVesselDto {
  return plainToInstance(UpdateVesselDto, fields);
}

const PIPE_OPTIONS = { whitelist: true, forbidNonWhitelisted: true } as const;

test('CreateVesselDto: vesselAbbreviation is accepted (the reported regression -- this used to 400)', async () => {
  const errors = await validate(createDto({ vesselAbbreviation: 'MVTS' }), PIPE_OPTIONS);
  assert.deepEqual(errors, []);
});

test('CreateVesselDto: omitting vesselAbbreviation is still valid', async () => {
  const errors = await validate(createDto(), PIPE_OPTIONS);
  assert.deepEqual(errors, []);
});

test('CreateVesselDto: a non-string vesselAbbreviation is rejected', async () => {
  const errors = await validate(createDto({ vesselAbbreviation: 12345 }), PIPE_OPTIONS);
  assert.ok(errors.some((e) => e.property === 'vesselAbbreviation'));
});

test('UpdateVesselDto: vesselAbbreviation is accepted (the reported regression -- this used to 400)', async () => {
  const errors = await validate(updateDto({ vesselAbbreviation: 'MVTS' }), PIPE_OPTIONS);
  assert.deepEqual(errors, []);
});

test('UpdateVesselDto: an empty update (field omitted) is still valid', async () => {
  const errors = await validate(updateDto(), PIPE_OPTIONS);
  assert.deepEqual(errors, []);
});

test('CreateVesselDto / UpdateVesselDto: an unrelated unknown field is still rejected (forbidNonWhitelisted still works)', async () => {
  const createErrors = await validate(createDto({ notARealField: 'x' }), PIPE_OPTIONS);
  assert.ok(createErrors.length > 0, 'an unrecognized field must still 400 -- this fix must not have disabled whitelisting entirely');
  const updateErrors = await validate(updateDto({ notARealField: 'x' }), PIPE_OPTIONS);
  assert.ok(updateErrors.length > 0);
});

// --- Persistence (VesselsService against a plain fake Repository) ---

class FakeVesselRepository {
  rows = new Map<string, Vessel>();

  create(partial: Partial<Vessel>): Vessel {
    return { ...partial } as Vessel;
  }

  async save(entity: Vessel): Promise<Vessel> {
    const withId = { ...entity, id: entity.id ?? randomUUID() } as Vessel;
    this.rows.set(withId.id, withId);
    return withId;
  }

  async update(criteria: { id: string }, patch: Partial<Vessel>): Promise<void> {
    const existing = this.rows.get(criteria.id);
    if (existing) this.rows.set(criteria.id, { ...existing, ...patch });
  }

  async findOne({ where }: { where: { id: string } }): Promise<Vessel | null> {
    return this.rows.get(where.id) ?? null;
  }

  async find(): Promise<Vessel[]> {
    return [...this.rows.values()];
  }

  async delete(): Promise<void> {
    throw new Error('not used by this spec');
  }
}

function makeService() {
  const repo = new FakeVesselRepository();
  const service = new VesselsService(repo as unknown as import('typeorm').Repository<Vessel>);
  return { service, repo };
}

test('create(): a sent vesselAbbreviation is persisted and read back', async () => {
  const { service } = makeService();
  const saved = await service.create(createDto({ vesselAbbreviation: 'MVTS' }), randomUUID());
  assert.equal(saved.vesselAbbreviation, 'MVTS');
  const found = await service.findOne(saved.id);
  assert.equal(found!.vesselAbbreviation, 'MVTS');
});

test('create(): omitting vesselAbbreviation leaves it unset, same as before this field existed', async () => {
  const { service } = makeService();
  const saved = await service.create(createDto(), randomUUID());
  assert.equal(saved.vesselAbbreviation, undefined);
});

test('update(): sets vesselAbbreviation on an existing vessel', async () => {
  const { service } = makeService();
  const created = await service.create(createDto(), randomUUID());
  const updated = await service.update(created.id, updateDto({ vesselAbbreviation: 'MVTS' }));
  assert.equal(updated!.vesselAbbreviation, 'MVTS');
});

test('update(): omitting vesselAbbreviation leaves an existing value untouched', async () => {
  const { service } = makeService();
  const created = await service.create(createDto({ vesselAbbreviation: 'MVTS' }), randomUUID());
  const updated = await service.update(created.id, updateDto({ name: 'Renamed' }));
  assert.equal(updated!.vesselAbbreviation, 'MVTS', 'an unrelated field update must not clear vesselAbbreviation');
  assert.equal(updated!.name, 'Renamed');
});
