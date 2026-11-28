"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const common_1 = require("@nestjs/common");
const quotation_lines_service_1 = require("./quotation-lines.service");
// Implement -- Quotation Permissions & Accepted Immutability, Correction 1
// (v177): update() must resolve the parent quotation's status and reject
// when it is accepted; remove() must NOT gain any such check -- the Delete
// Workflow (quotation and quotation-line DELETE alike) is explicitly out of
// scope for this task. Fakes `DataSource.transaction`/`manager.query`
// directly, routed by a substring of the SQL, matching this repo's existing
// node:test convention.
function makeService(opts) {
    const repoUpdateCalls = [];
    const repoDeleteCalls = [];
    const fakeLineRepo = {
        update: async (criteria, patch) => {
            repoUpdateCalls.push({ criteria, patch });
        },
        delete: async (criteria) => {
            repoDeleteCalls.push(criteria);
        },
        findOne: async () => null,
    };
    const manager = {
        query: async (sql) => {
            if (sql.includes('FOR UPDATE OF q')) {
                return opts.lineExists === false ? [] : [{ status: opts.parentStatus }];
            }
            return [];
        },
        getRepository: () => fakeLineRepo,
    };
    const dataSource = {
        transaction: async (cb) => cb(manager),
    };
    const lineRepository = fakeLineRepo;
    const service = new quotation_lines_service_1.QuotationLineService(lineRepository, dataSource);
    return { service, repoUpdateCalls, repoDeleteCalls };
}
(0, node_test_1.test)('update(): rejects a line edit when the parent quotation is accepted, no write issued', async () => {
    const { service, repoUpdateCalls } = makeService({ parentStatus: 'accepted' });
    await strict_1.default.rejects(() => service.update('line1', { description: 'tampered' }), (err) => {
        strict_1.default.ok(err instanceof common_1.ForbiddenException);
        strict_1.default.equal(err.getResponse().errorCode, 'QUOTATION_ACCEPTED_IMMUTABLE');
        return true;
    });
    strict_1.default.deepEqual(repoUpdateCalls, []);
});
(0, node_test_1.test)('update(): a line on a draft quotation can still be edited (regression)', async () => {
    const { service, repoUpdateCalls } = makeService({ parentStatus: 'draft' });
    await service.update('line1', { description: 'ok' });
    strict_1.default.equal(repoUpdateCalls.length, 1);
});
(0, node_test_1.test)('update(): a line on a sent quotation can still be edited (regression)', async () => {
    const { service, repoUpdateCalls } = makeService({ parentStatus: 'sent' });
    await service.update('line1', { description: 'ok' });
    strict_1.default.equal(repoUpdateCalls.length, 1);
});
// Correction 1's explicit boundary: remove() gets no new restriction.
// This is not "testable" as an absence of code, so this just confirms
// remove()'s existing, unmodified behavior -- deleting a line on an
// accepted quotation still succeeds, exactly as before this task.
(0, node_test_1.test)('remove(): deleting a line on an accepted quotation still succeeds -- unchanged, not restricted by this task', async () => {
    const { service, repoDeleteCalls } = makeService({ parentStatus: 'accepted' });
    await service.remove('line1');
    strict_1.default.equal(repoDeleteCalls.length, 1);
});
