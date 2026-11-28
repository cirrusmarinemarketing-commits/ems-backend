"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const common_1 = require("@nestjs/common");
const technician_reports_service_1 = require("./technician-reports.service");
const team_member_entity_1 = require("../team-members/entities/team-member.entity");
// [Restore access_scope, make it editable, add profile photo upload,
// claude_prompt.txt] "Unit tests ... for the restored guard behaviour"
// (rule 3) -- the two technician-reports.service.ts guards this task
// restores verbatim from the pre-v45 dist source. Both guards run
// immediately after `teamMemberService.findOne()`, before touching any of
// this service's other four constructor dependencies -- so every fake
// below but `teamMemberService` throws if it's ever actually called,
// proving the guard short-circuits exactly where it should rather than
// merely happening to not fail for some other reason.
function neverCalled(label) {
    return new Proxy({}, {
        get(_t, prop) {
            return (..._args) => {
                throw new Error(`${label}.${String(prop)} should not have been called -- the access-scope guard must short-circuit before this`);
            };
        },
    });
}
function makeService(technician) {
    const teamMemberService = {
        findOne: async () => (technician ? Object.assign(new team_member_entity_1.TeamMember(), technician) : null),
    };
    return new technician_reports_service_1.TechnicianReportService(neverCalled('technicianReportRepository'), teamMemberService, neverCalled('workSessionService'), neverCalled('workingScheduleService'), neverCalled('dataSource'));
}
function baseTechnician(accessScope) {
    return { id: 'tech-1', name: 'Test Technician', accessScope };
}
(0, node_test_1.test)('createOfficeReport: a field_only technician is rejected with the restored message', async () => {
    const service = makeService(baseTechnician('field_only'));
    await strict_1.default.rejects(() => service.create('tech-1', 'creator-1', { workDescription: 'did stuff' }), (err) => {
        strict_1.default.ok(err instanceof common_1.ForbiddenException);
        strict_1.default.match(err.message, /field_only.*office report flow/);
        return true;
    });
});
(0, node_test_1.test)('createOfficeReport: a hybrid technician is NOT rejected by the access-scope check (fails later, on a different dependency)', async () => {
    const service = makeService(baseTechnician('hybrid'));
    // Proves the guard passed: the failure that DOES occur is the next thing
    // this method does (resolveTodaysAttendanceWindow -> dataSource.query),
    // not a ForbiddenException -- if the access-scope guard had wrongly
    // fired, this would be a ForbiddenException instead.
    await strict_1.default.rejects(() => service.create('tech-1', 'creator-1', { workDescription: 'did stuff' }), (err) => !(err instanceof common_1.ForbiddenException));
});
(0, node_test_1.test)('createOfficeReport: an office_only technician is NOT rejected by the access-scope check', async () => {
    const service = makeService(baseTechnician('office_only'));
    await strict_1.default.rejects(() => service.create('tech-1', 'creator-1', { workDescription: 'did stuff' }), (err) => !(err instanceof common_1.ForbiddenException));
});
(0, node_test_1.test)('createOfficeReport: a null (unrestricted) access scope is NOT rejected by the access-scope check', async () => {
    const service = makeService(baseTechnician(null));
    await strict_1.default.rejects(() => service.create('tech-1', 'creator-1', { workDescription: 'did stuff' }), (err) => !(err instanceof common_1.ForbiddenException));
});
(0, node_test_1.test)('create (Work-Order path): an office_only technician is rejected with the restored message', async () => {
    const service = makeService(baseTechnician('office_only'));
    await strict_1.default.rejects(() => service.create('tech-1', 'creator-1', { workOrderId: 'wo-1', workType: 'service', workDescription: 'fixed stuff' }), (err) => {
        strict_1.default.ok(err instanceof common_1.ForbiddenException);
        strict_1.default.match(err.message, /office_only.*not a Work Order/);
        return true;
    });
});
(0, node_test_1.test)('create (Work-Order path): a field_only technician is NOT rejected by the access-scope check', async () => {
    const service = makeService(baseTechnician('field_only'));
    await strict_1.default.rejects(() => service.create('tech-1', 'creator-1', { workOrderId: 'wo-1', workType: 'service', workDescription: 'fixed stuff' }), (err) => !(err instanceof common_1.ForbiddenException));
});
(0, node_test_1.test)('create (Work-Order path): a missing technician is still a plain 404, not a ForbiddenException', async () => {
    const service = makeService(null);
    await strict_1.default.rejects(() => service.create('ghost', 'creator-1', { workOrderId: 'wo-1', workType: 'service', workDescription: 'x' }), (err) => err instanceof common_1.NotFoundException);
});
