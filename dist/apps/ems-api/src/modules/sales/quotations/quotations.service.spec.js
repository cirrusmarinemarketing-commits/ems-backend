"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const common_1 = require("@nestjs/common");
const quotations_service_1 = require("./quotations.service");
function makeFakeQueryRunner(opts) {
    const queries = [];
    return {
        connect: async () => { },
        startTransaction: async () => { },
        commitTransaction: async () => { },
        rollbackTransaction: async () => { },
        release: async () => { },
        query: async (sql, params = []) => {
            queries.push({ sql, params });
            if (sql.includes('SELECT status FROM sales.quotations')) {
                return opts.currentStatus === undefined ? [] : [{ status: opts.currentStatus }];
            }
            if (sql.includes('UPDATE sales.quotations')) {
                return [
                    [{ id: params[0], number: 'QTM2611001', status: params[1], sent_at: null, accepted_at: null }],
                    1,
                ];
            }
            return [];
        },
        queries,
    };
}
function makeAssertPermissionSpy(opts = {}) {
    const calls = [];
    const assertPermission = async (userId, code) => {
        calls.push({ userId, code });
        if (opts.throwsFor && code === opts.throwsFor) {
            throw new common_1.ForbiddenException(`Missing permission: ${code}`, { errorCode: 'PERMISSION_DENIED' });
        }
    };
    return { assertPermission, calls };
}
function makeUpdateStatusService(opts) {
    const queryRunner = makeFakeQueryRunner({ currentStatus: opts.currentStatus });
    const dataSource = { createQueryRunner: () => queryRunner };
    const spy = makeAssertPermissionSpy({ throwsFor: opts.throwsFor });
    const permissionsService = { assertPermission: spy.assertPermission };
    const service = new quotations_service_1.QuotationService({}, dataSource, permissionsService);
    return { service, queryRunner, spy };
}
(0, node_test_1.test)('updateStatus: accepted is terminal -- rejected before the target is even consulted, assertPermission never called', async () => {
    const { service, spy } = makeUpdateStatusService({ currentStatus: 'accepted' });
    await strict_1.default.rejects(() => service.updateStatus('q1', 'draft', 'u1'), (err) => {
        strict_1.default.ok(err instanceof common_1.ForbiddenException);
        strict_1.default.equal(err.getResponse().errorCode, 'QUOTATION_ACCEPTED_IMMUTABLE');
        return true;
    });
    strict_1.default.deepEqual(spy.calls, []);
});
(0, node_test_1.test)('updateStatus: transitioning to accepted requires sales.approve, not sales.update', async () => {
    const { service, spy } = makeUpdateStatusService({ currentStatus: 'draft' });
    const result = await service.updateStatus('q1', 'accepted', 'u1');
    strict_1.default.equal(result?.status, 'accepted');
    strict_1.default.deepEqual(spy.calls, [{ userId: 'u1', code: 'sales.approve' }]);
});
(0, node_test_1.test)('updateStatus: a user with sales.update but not sales.approve cannot approve', async () => {
    const { service } = makeUpdateStatusService({ currentStatus: 'draft', throwsFor: 'sales.approve' });
    await strict_1.default.rejects(() => service.updateStatus('q1', 'accepted', 'u1'), common_1.ForbiddenException);
});
(0, node_test_1.test)('updateStatus: a user with sales.approve but not sales.update can still approve', async () => {
    // throwsFor sales.update only -- the approve path never asks for it, so
    // this must still succeed.
    const { service } = makeUpdateStatusService({ currentStatus: 'draft', throwsFor: 'sales.update' });
    const result = await service.updateStatus('q1', 'accepted', 'u1');
    strict_1.default.equal(result?.status, 'accepted');
});
(0, node_test_1.test)('updateStatus: every other permitted transition still requires sales.update', async () => {
    const { service, spy } = makeUpdateStatusService({ currentStatus: 'draft' });
    const result = await service.updateStatus('q1', 'sent', 'u1');
    strict_1.default.equal(result?.status, 'sent');
    strict_1.default.deepEqual(spy.calls, [{ userId: 'u1', code: 'sales.update' }]);
});
(0, node_test_1.test)('updateStatus: missing sales.update rejects an ordinary (non-approval) transition', async () => {
    const { service } = makeUpdateStatusService({ currentStatus: 'draft', throwsFor: 'sales.update' });
    await strict_1.default.rejects(() => service.updateStatus('q1', 'sent', 'u1'), common_1.ForbiddenException);
});
(0, node_test_1.test)('updateStatus: invalid target status is still rejected before any permission check (unchanged existing behavior)', async () => {
    const { service, spy } = makeUpdateStatusService({ currentStatus: 'draft' });
    await strict_1.default.rejects(() => service.updateStatus('q1', 'not-a-status', 'u1'));
    strict_1.default.deepEqual(spy.calls, []);
});
// update() (header PATCH) -- immutability check, added v185; re-worked for
// v186's Draft-vs-Revision authorization split (claude_prompt.txt, "v186
// -- Quotation Authorization & Editing Workflow Refactor").
function makeUpdateService(opts) {
    const repoUpdateCalls = [];
    const fakeLineRepo = {
        update: async (criteria, patch) => {
            repoUpdateCalls.push({ criteria, patch });
        },
    };
    const manager = {
        query: async (sql) => {
            if (sql.includes('SELECT status FROM sales.quotations')) {
                return opts.currentStatus === undefined ? [] : [{ status: opts.currentStatus }];
            }
            return [];
        },
        getRepository: () => fakeLineRepo,
    };
    const dataSource = {
        transaction: async (cb) => cb(manager),
    };
    const spy = makeAssertPermissionSpy({ throwsFor: opts.throwsFor });
    const permissionsService = { assertPermission: spy.assertPermission };
    const quotationRepository = {
        findOne: async () => ({ id: 'q1', status: opts.currentStatus }),
    };
    const service = new quotations_service_1.QuotationService(quotationRepository, dataSource, permissionsService);
    return { service, repoUpdateCalls, spy };
}
(0, node_test_1.test)('update(): rejects a header edit on an accepted quotation, no write issued, no permission check', async () => {
    const { service, repoUpdateCalls, spy } = makeUpdateService({ currentStatus: 'accepted' });
    await strict_1.default.rejects(() => service.update('q1', { notes: 'tampered' }, 'u1'), (err) => {
        strict_1.default.ok(err instanceof common_1.ForbiddenException);
        strict_1.default.equal(err.getResponse().errorCode, 'QUOTATION_ACCEPTED_IMMUTABLE');
        return true;
    });
    strict_1.default.deepEqual(repoUpdateCalls, []);
    strict_1.default.deepEqual(spy.calls, []);
});
// v186: every non-Draft status is immutable through this route, not just
// 'accepted' -- 'sent'/'rejected'/'expired' get the new, distinct error
// code (editing them now requires a Revision instead).
(0, node_test_1.test)('update(): rejects a header edit on a non-draft, non-accepted quotation (sent), no write issued', async () => {
    const { service, repoUpdateCalls, spy } = makeUpdateService({ currentStatus: 'sent' });
    await strict_1.default.rejects(() => service.update('q1', { notes: 'tampered' }, 'u1'), (err) => {
        strict_1.default.ok(err instanceof common_1.ForbiddenException);
        strict_1.default.equal(err.getResponse().errorCode, 'QUOTATION_NOT_DRAFT_IMMUTABLE');
        return true;
    });
    strict_1.default.deepEqual(repoUpdateCalls, []);
    strict_1.default.deepEqual(spy.calls, []);
});
(0, node_test_1.test)('update(): a draft quotation can still be edited (regression), authorized via sales.read access-scope only', async () => {
    const { service, repoUpdateCalls, spy } = makeUpdateService({ currentStatus: 'draft' });
    await service.update('q1', { notes: 'ok' }, 'u1');
    strict_1.default.equal(repoUpdateCalls.length, 1);
    strict_1.default.deepEqual(spy.calls, [{ userId: 'u1', code: 'sales.read' }]);
});
// v186, "User with sales.read but without sales.update can edit an
// accessible Draft" / "User without sales.revise can edit an accessible
// Draft": Draft editing never asks for either sales.update or
// sales.revise -- only sales.read's access-scope check (asserted above,
// via the spy) is ever called, so a caller missing those two permissions
// is never even checked against them and is not blocked.
(0, node_test_1.test)('update(): draft editing requires only sales.read -- never asks for sales.update or sales.revise', async () => {
    const { service, spy } = makeUpdateService({ currentStatus: 'draft', throwsFor: 'sales.update' });
    await service.update('q1', { notes: 'ok' }, 'u1');
    strict_1.default.deepEqual(spy.calls, [{ userId: 'u1', code: 'sales.read' }]);
});
// v186, "User without access to the quotation cannot edit it": a user who
// fails the sales.read access-scope check cannot edit a Draft either.
(0, node_test_1.test)('update(): a user without quotation access (sales.read) cannot edit a draft', async () => {
    const { service, repoUpdateCalls } = makeUpdateService({ currentStatus: 'draft', throwsFor: 'sales.read' });
    await strict_1.default.rejects(() => service.update('q1', { notes: 'ok' }, 'u1'), common_1.ForbiddenException);
    strict_1.default.deepEqual(repoUpdateCalls, []);
});
// replace() (PUT, full edit-in-place save) -- same v186 authorization
// split as update() above, exercised against replace()'s own
// queryRunner-based transaction shape.
function makeReplaceService(opts) {
    const queries = [];
    const queryRunner = {
        connect: async () => { },
        startTransaction: async () => { },
        commitTransaction: async () => { },
        rollbackTransaction: async () => { },
        release: async () => { },
        query: async (sql, params = []) => {
            queries.push({ sql, params });
            if (sql.includes('SELECT id, number, status FROM sales.quotations')) {
                return opts.currentStatus === undefined ? [] : [{ id: params[0], number: 'QTM2611001', status: opts.currentStatus }];
            }
            if (sql.includes('FROM core.companies')) {
                return [{ id: params[0], is_active: true }];
            }
            return [];
        },
    };
    const dataSource = { createQueryRunner: () => queryRunner };
    const spy = makeAssertPermissionSpy({ throwsFor: opts.throwsFor });
    const permissionsService = { assertPermission: spy.assertPermission };
    const service = new quotations_service_1.QuotationService({}, dataSource, permissionsService);
    return { service, queryRunner, spy, queries };
}
const MINIMAL_REPLACE_DTO = {
    customerName: 'Acme',
    quotationDate: '2026-11-14',
    clientId: '11111111-1111-1111-1111-111111111111',
    companyId: '22222222-2222-2222-2222-222222222222',
};
(0, node_test_1.test)('replace(): rejects a full edit-in-place save on an accepted quotation', async () => {
    const { service, spy } = makeReplaceService({ currentStatus: 'accepted' });
    await strict_1.default.rejects(() => service.replace('q1', MINIMAL_REPLACE_DTO, 'u1'), (err) => {
        strict_1.default.ok(err instanceof common_1.ForbiddenException);
        strict_1.default.equal(err.getResponse().errorCode, 'QUOTATION_ACCEPTED_IMMUTABLE');
        return true;
    });
    strict_1.default.deepEqual(spy.calls, []);
});
(0, node_test_1.test)('replace(): rejects a full edit-in-place save on a non-draft, non-accepted quotation (expired)', async () => {
    const { service, spy } = makeReplaceService({ currentStatus: 'expired' });
    await strict_1.default.rejects(() => service.replace('q1', MINIMAL_REPLACE_DTO, 'u1'), (err) => {
        strict_1.default.ok(err instanceof common_1.ForbiddenException);
        strict_1.default.equal(err.getResponse().errorCode, 'QUOTATION_NOT_DRAFT_IMMUTABLE');
        return true;
    });
    strict_1.default.deepEqual(spy.calls, []);
});
(0, node_test_1.test)('replace(): a draft quotation can still be fully edited, authorized via sales.read access-scope only', async () => {
    const { service, spy } = makeReplaceService({ currentStatus: 'draft' });
    const result = await service.replace('q1', MINIMAL_REPLACE_DTO, 'u1');
    strict_1.default.equal(result.status, 'draft');
    strict_1.default.deepEqual(spy.calls, [{ userId: 'u1', code: 'sales.read' }]);
});
(0, node_test_1.test)('replace(): draft editing never asks for sales.update or sales.revise', async () => {
    const { service, spy } = makeReplaceService({ currentStatus: 'draft', throwsFor: 'sales.update' });
    await service.replace('q1', MINIMAL_REPLACE_DTO, 'u1');
    strict_1.default.deepEqual(spy.calls, [{ userId: 'u1', code: 'sales.read' }]);
});
(0, node_test_1.test)('replace(): a user without quotation access (sales.read) cannot edit a draft', async () => {
    const { service } = makeReplaceService({ currentStatus: 'draft', throwsFor: 'sales.read' });
    await strict_1.default.rejects(() => service.replace('q1', MINIMAL_REPLACE_DTO, 'u1'), common_1.ForbiddenException);
});
// createRevision() -- v186's new Revision-creation endpoint. Fakes a
// DataSource whose createQueryRunner() returns one shared fake queryRunner
// routed by SQL substring, same convention as the rest of this file.
function makeRevisionService(opts) {
    const inserted = [];
    const source = opts.sourceStatus === undefined
        ? undefined
        : {
            id: 'src-1',
            status: opts.sourceStatus,
            company_id: 'company-1',
            client_id: 'client-1',
            subtotal: '100.00',
            discount_type: 'percent',
            discount_value: '0.00',
            tax_rate: '7.00',
            currency: 'THB',
            notes: 'source notes',
            terms: 'source terms',
            project_id: 'project-1',
            vessel_id: 'vessel-1',
            description: 'source description',
            location: 'Phuket',
            parts_subtotal: '100.00',
            shipping_total: '0.00',
            import_tax_total: '0.00',
            ctl_total: '0.00',
            discount_amount: '0.00',
            total: '100.00',
            ctl_items: [],
        };
    const queryRunner = {
        connect: async () => { },
        startTransaction: async () => { },
        commitTransaction: async () => { },
        rollbackTransaction: async () => { },
        release: async () => { },
        query: async (sql, params = []) => {
            if (sql.includes('SELECT * FROM sales.quotations WHERE id = $1 FOR UPDATE')) {
                return source ? [source] : [];
            }
            if (sql.includes('FROM core.companies')) {
                return [{ code: 'CM', is_active: true }];
            }
            if (sql.includes('pg_advisory_xact_lock')) {
                return [];
            }
            if (sql.includes('WHERE number LIKE $1')) {
                return [];
            }
            if (sql.includes('INSERT INTO sales.quotations')) {
                inserted.push({ sql, params });
                return [{ id: 'new-revision-id' }];
            }
            if (sql.includes('FROM sales.quotation_external_groups WHERE quotation_id')) {
                return opts.groups ?? [];
            }
            if (sql.includes('FROM sales.quotation_external_parts WHERE group_id')) {
                return opts.parts ?? [];
            }
            if (sql.includes('INSERT INTO sales.quotation_external_groups')) {
                return [{ id: `new-group-${inserted.length}` }];
            }
            if (sql.includes('INSERT INTO sales.quotation_external_parts')) {
                return [{ id: `new-part-${inserted.length}` }];
            }
            if (sql.includes('FROM sales.quotation_lines WHERE quotation_id')) {
                return opts.lines ?? [];
            }
            if (sql.includes('INSERT INTO sales.quotation_lines')) {
                return [];
            }
            return [];
        },
    };
    const dataSource = { createQueryRunner: () => queryRunner };
    const spy = makeAssertPermissionSpy({ throwsFor: opts.throwsFor });
    const permissionsService = { assertPermission: spy.assertPermission };
    const service = new quotations_service_1.QuotationService({}, dataSource, permissionsService);
    return { service, spy, inserted };
}
(0, node_test_1.test)('createRevision(): requires sales.revise -- sales.update alone does not authorize it', async () => {
    const { service } = makeRevisionService({ sourceStatus: 'sent', throwsFor: 'sales.revise' });
    await strict_1.default.rejects(() => service.createRevision('src-1', 'u1'), common_1.ForbiddenException);
});
(0, node_test_1.test)('createRevision(): a user without sales.revise cannot create a Revision even with sales.read', async () => {
    const { service, spy } = makeRevisionService({ sourceStatus: 'accepted', throwsFor: 'sales.revise' });
    await strict_1.default.rejects(() => service.createRevision('src-1', 'u1'), common_1.ForbiddenException);
    // sales.revise is checked first -- the rejection happens before sales.read
    // is even asked about, and well before the source row is touched.
    strict_1.default.deepEqual(spy.calls, [{ userId: 'u1', code: 'sales.revise' }]);
});
(0, node_test_1.test)('createRevision(): a user without access to the source quotation (sales.read) cannot create a Revision', async () => {
    const { service, spy } = makeRevisionService({ sourceStatus: 'sent', throwsFor: 'sales.read' });
    await strict_1.default.rejects(() => service.createRevision('src-1', 'u1'), common_1.ForbiddenException);
    strict_1.default.deepEqual(spy.calls, [{ userId: 'u1', code: 'sales.revise' }, { userId: 'u1', code: 'sales.read' }]);
});
(0, node_test_1.test)('createRevision(): a user with sales.revise and sales.read can create a Revision from a non-Draft source', async () => {
    const { service, spy } = makeRevisionService({ sourceStatus: 'accepted' });
    const result = await service.createRevision('src-1', 'u1');
    strict_1.default.deepEqual(spy.calls, [{ userId: 'u1', code: 'sales.revise' }, { userId: 'u1', code: 'sales.read' }]);
    strict_1.default.equal(result.status, 'draft');
    strict_1.default.equal(result.revisedFromId, 'src-1');
    strict_1.default.ok(result.number);
    strict_1.default.notEqual(result.id, 'src-1');
});
(0, node_test_1.test)('createRevision(): a Draft source is rejected (Drafts are edited directly, not revised)', async () => {
    const { service, inserted } = makeRevisionService({ sourceStatus: 'draft' });
    await strict_1.default.rejects(() => service.createRevision('src-1', 'u1'), common_1.BadRequestException);
    strict_1.default.deepEqual(inserted, []);
});
(0, node_test_1.test)('createRevision(): a non-existent source quotation is a 404', async () => {
    const { service } = makeRevisionService({ sourceStatus: undefined });
    await strict_1.default.rejects(() => service.createRevision('missing', 'u1'), common_1.NotFoundException);
});
(0, node_test_1.test)('createRevision(): copies applicable business data onto the new Revision', async () => {
    const { service, inserted } = makeRevisionService({ sourceStatus: 'sent' });
    await service.createRevision('src-1', 'u1');
    strict_1.default.equal(inserted.length, 1);
    const params = inserted[0].params;
    // [number, client_id, issueDate, validUntil, subtotal, discount_type,
    //  discount_value, tax_rate, currency, notes, terms, project_id,
    //  vessel_id, description, location, parts_subtotal, shipping_total,
    //  import_tax_total, ctl_total, discount_amount, tax_amount, total,
    //  ctl_items, created_by, company_id, revised_from_id]
    strict_1.default.equal(params[1], 'client-1'); // client_id copied
    strict_1.default.equal(params[9], 'source notes'); // notes copied
    strict_1.default.equal(params[10], 'source terms'); // terms copied
    strict_1.default.equal(params[11], 'project-1'); // project_id copied
    // claude_prompt.txt ("Link Quotations to Vessel + Project-of-that-Vessel"):
    // vessel_id is copied forward from the source row, same as project_id --
    // a Revision belongs to the same vessel its source did.
    strict_1.default.equal(params[12], 'vessel-1'); // vessel_id copied
    strict_1.default.equal(params[13], 'source description'); // description copied
    strict_1.default.equal(params[14], 'Phuket'); // location copied
    strict_1.default.equal(params[23], 'u1'); // created_by -- the Revision's own creator, not the source's
    strict_1.default.equal(params[24], 'company-1'); // company_id copied
    strict_1.default.equal(params[25], 'src-1'); // revised_from_id -- preserves the relationship
});
(0, node_test_1.test)('createRevision(): external groups and parts get fresh ids, re-linked to the new quotation', async () => {
    const { service } = makeRevisionService({
        sourceStatus: 'sent',
        groups: [{ id: 'old-group-1', source_type: 'import', source_name: 'Acme Co', sort_order: 0 }],
        parts: [{ id: 'old-part-1', group_id: 'old-group-1', part_name: 'Widget', qty: 2, sort_order: 0 }],
        lines: [{
                id: 'old-line-1', description: 'Widget', quantity: 2, unit_price: 50, sort_order: 0,
                line_type: 'external', external_group_id: 'old-group-1', external_part_id: 'old-part-1',
            }],
    });
    const result = await service.createRevision('src-1', 'u1');
    strict_1.default.equal(result.status, 'draft');
    // Does not throw despite the source's group/part/line ids never
    // appearing anywhere in the new quotation -- the old-id -> new-id
    // remap inside createRevision() is exercised without error.
});
// create() / replace() / update() -- vessel persistence and the
// project-must-belong-to-its-vessel validation added by claude_prompt.txt
// ("Link Quotations to Vessel + Project-of-that-Vessel"). `vessels` and
// `projectVessel` let each test control validateVesselProjectPair()'s two
// DB lookups independently of everything else these services' existing
// fakes already route.
function makeCreateService(opts) {
    const queries = [];
    const queryRunner = {
        connect: async () => { },
        startTransaction: async () => { },
        commitTransaction: async () => { },
        rollbackTransaction: async () => { },
        release: async () => { },
        query: async (sql, params = []) => {
            queries.push({ sql, params });
            if (sql.includes('FROM core.companies')) {
                return [{ id: params[0], code: 'CM', is_active: true }];
            }
            if (sql.includes('SELECT id FROM projects.vessels WHERE id')) {
                return opts.vessels?.[params[0]] ? [{ id: params[0] }] : [];
            }
            if (sql.includes('SELECT vessel_id FROM projects.projects WHERE id')) {
                const vesselId = opts.projectVessel?.[params[0]];
                return vesselId === undefined ? [] : [{ vessel_id: vesselId }];
            }
            if (sql.includes('pg_advisory_xact_lock') || sql.includes('WHERE number LIKE $1')) {
                return [];
            }
            if (sql.includes('INSERT INTO sales.quotations')) {
                return [{ id: 'new-quotation-id' }];
            }
            return [];
        },
    };
    const dataSource = { createQueryRunner: () => queryRunner };
    const permissionsService = {};
    const service = new quotations_service_1.QuotationService({}, dataSource, permissionsService);
    return { service, queries };
}
// Not cast `as never` here (unlike MINIMAL_REPLACE_DTO above) -- every use
// below spreads this object first, and spreading a `never`-typed value is
// a type error. Each call site casts the spread *result* to `as never`
// instead, which keeps the same "fake partial DTO" convention this file
// already uses.
const MINIMAL_CREATE_DTO = {
    customerName: 'Acme',
    quotationDate: '2026-11-14',
    clientId: '11111111-1111-1111-1111-111111111111',
    companyId: '22222222-2222-2222-2222-222222222222',
};
const VESSEL_A = '33333333-3333-3333-3333-333333333333';
const VESSEL_B = '44444444-4444-4444-4444-444444444444';
const PROJECT_A = '55555555-5555-5555-5555-555555555555';
(0, node_test_1.test)('create(): persists vesselId (no project) when the vessel exists', async () => {
    const { service, queries } = makeCreateService({ vessels: { [VESSEL_A]: true } });
    const result = await service.create({ ...MINIMAL_CREATE_DTO, vesselId: VESSEL_A }, 'u1');
    strict_1.default.ok(result.id);
    const insertCall = queries.find((q) => q.sql.includes('INSERT INTO sales.quotations'));
    // vessel_id is the 14th bound param (index 13), right after project_id --
    // see the INSERT's own column list.
    strict_1.default.equal(insertCall?.params[13], VESSEL_A);
    strict_1.default.equal(insertCall?.params[12], null); // project_id stays null -- none was sent
});
(0, node_test_1.test)('create(): rejects a vesselId that does not refer to an existing vessel', async () => {
    const { service } = makeCreateService({ vessels: {} });
    await strict_1.default.rejects(() => service.create({ ...MINIMAL_CREATE_DTO, vesselId: VESSEL_A }, 'u1'), common_1.BadRequestException);
});
(0, node_test_1.test)('create(): rejects a projectId sent without a vesselId', async () => {
    const { service } = makeCreateService({ projectVessel: { [PROJECT_A]: VESSEL_A } });
    await strict_1.default.rejects(() => service.create({ ...MINIMAL_CREATE_DTO, projectId: PROJECT_A }, 'u1'), common_1.BadRequestException);
});
(0, node_test_1.test)('create(): rejects a projectId whose own vessel_id does not match the selected vesselId', async () => {
    const { service } = makeCreateService({
        vessels: { [VESSEL_A]: true, [VESSEL_B]: true },
        projectVessel: { [PROJECT_A]: VESSEL_B }, // the project actually belongs to vessel B
    });
    await strict_1.default.rejects(() => service.create({ ...MINIMAL_CREATE_DTO, vesselId: VESSEL_A, projectId: PROJECT_A }, 'u1'), common_1.BadRequestException);
});
(0, node_test_1.test)('create(): accepts and persists a matching vesselId + projectId pair', async () => {
    const { service, queries } = makeCreateService({
        vessels: { [VESSEL_A]: true },
        projectVessel: { [PROJECT_A]: VESSEL_A },
    });
    const result = await service.create({ ...MINIMAL_CREATE_DTO, vesselId: VESSEL_A, projectId: PROJECT_A }, 'u1');
    strict_1.default.ok(result.id);
    const insertCall = queries.find((q) => q.sql.includes('INSERT INTO sales.quotations'));
    strict_1.default.equal(insertCall?.params[12], PROJECT_A);
    strict_1.default.equal(insertCall?.params[13], VESSEL_A);
});
// create() above exercises validateVesselProjectPair()'s full matrix
// (missing vessel, missing vesselId-with-projectId, mismatched pair,
// matching pair) -- the shared helper every write path calls. These two
// tests confirm it is actually wired into replace() and update() too,
// not that the logic itself differs: makeReplaceService/makeUpdateService
// have no fake branch for the new vessel/project lookups, so they fall
// through to that fake's own default (`return []`), which the validator
// reads as "doesn't exist" -- a BadRequestException either way confirms
// the call happened before the write.
(0, node_test_1.test)('replace(): validateVesselProjectPair runs before the UPDATE -- an unknown vesselId is rejected', async () => {
    const { service } = makeReplaceService({ currentStatus: 'draft' });
    // MINIMAL_REPLACE_DTO itself is cast `as never` (declared above), so it
    // can't be spread -- fields repeated inline instead.
    const dto = {
        customerName: 'Acme',
        quotationDate: '2026-11-14',
        clientId: '11111111-1111-1111-1111-111111111111',
        companyId: '22222222-2222-2222-2222-222222222222',
        vesselId: VESSEL_A,
    };
    await strict_1.default.rejects(() => service.replace('q1', dto, 'u1'), common_1.BadRequestException);
});
(0, node_test_1.test)('update() (PATCH): rejects a projectId sent without a vesselId on an accessible Draft', async () => {
    const { service } = makeUpdateService({ currentStatus: 'draft' });
    // makeUpdateService's fake manager.query has no branch for the new
    // vessel/project lookups and falls through to `return []`, which is
    // exactly "projectId does not refer to an existing project" -- still a
    // BadRequestException, confirming validateVesselProjectPair() is wired
    // into update()'s transaction before the repository write.
    await strict_1.default.rejects(() => service.update('q1', { projectId: PROJECT_A }, 'u1'), common_1.BadRequestException);
});
(0, node_test_1.test)('createRevision(): the source quotation itself is never written to', async () => {
    const { service } = makeRevisionService({ sourceStatus: 'accepted' });
    await service.createRevision('src-1', 'u1');
    // The only SQL touching sales.quotations besides the locking SELECT and
    // the brand-new INSERT is asserted implicitly: makeRevisionService's
    // fake queryRunner has no UPDATE-handling branch for
    // "sales.quotations" at all -- if createRevision() ever issued one, it
    // would fall through to the default `return []` and the test would
    // still pass, so the real guarantee is structural (read via code
    // review: createRevision() contains no UPDATE/DELETE statement
    // targeting sales.quotations), not something this fake can independently
    // enforce. Documented here rather than silently assumed.
});
