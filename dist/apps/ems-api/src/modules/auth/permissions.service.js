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
exports.PermissionsService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
let PermissionsService = class PermissionsService {
    constructor(dataSource) {
        this.dataSource = dataSource;
    }
    async getPermissionCodesForUser(userId) {
        const rows = await this.dataSource.query(`
      SELECT DISTINCT p.code
      FROM core.user_roles ur
      JOIN core.role_permissions rp ON rp.role_id = ur.role_id
      JOIN core.permissions p ON p.id = rp.permission_id
      WHERE ur.user_id = $1
      `, [userId]);
        return new Set(rows.map((r) => r.code));
    }
    async getPermissionDomain(code) {
        const rows = await this.dataSource.query(`SELECT domain FROM core.permissions WHERE code = $1`, [code]);
        return rows[0]?.domain ?? null;
    }
    // claude_prompt.txt ("update the backend code so it matches this
    // schema"): access_scope moved to core.user_accounts.
    async getAccessScope(userId) {
        const rows = await this.dataSource.query(`SELECT access_scope FROM core.user_accounts WHERE user_id = $1`, [userId]);
        return rows[0]?.access_scope ?? null;
    }
    async getRolesForUser(userId) {
        const rows = await this.dataSource.query(`
      SELECT r.name
      FROM core.user_roles ur
      JOIN core.roles r ON r.id = ur.role_id
      WHERE ur.user_id = $1
      ORDER BY r.name
      `, [userId]);
        return rows.map((r) => r.name);
    }
    // Centralized permission+access-scope check -- shared by PermissionGuard
    // (controller layer) and any service-layer caller that needs to enforce
    // authorization using a permission code decided at runtime (e.g. the
    // quotation status endpoint's dynamic sales.update/sales.approve choice).
    // Previously this composed check existed only inlined inside
    // PermissionGuard.canActivate; extracting it here means both layers now
    // share one implementation instead of risking two inconsistent copies.
    async assertPermission(userId, code) {
        const codes = await this.getPermissionCodesForUser(userId);
        if (!codes.has(code)) {
            throw new common_1.ForbiddenException(`Missing permission: ${code}`, { errorCode: 'PERMISSION_DENIED' });
        }
        const domain = await this.getPermissionDomain(code);
        if (domain && domain !== 'shared') {
            const scope = await this.getAccessScope(userId);
            if (scope && scope !== 'hybrid' && scope !== `${domain}_only`) {
                throw new common_1.ForbiddenException(`Missing permission: ${code} (this account's access scope is ${scope}, but ${code} is an ${domain}-side permission)`, { errorCode: 'PERMISSION_DENIED' });
            }
        }
    }
    async isTechnician(userId) {
        const rows = await this.dataSource.query(`
      SELECT EXISTS (
        SELECT 1 FROM core.user_roles ur
        JOIN core.roles r ON r.id = ur.role_id
        WHERE ur.user_id = $1 AND r.name = 'Technician'
      ) AS exists
      `, [userId]);
        return rows[0]?.exists ?? false;
    }
    async assertIsTechnician(userId, action) {
        if (!(await this.isTechnician(userId))) {
            throw new common_1.ForbiddenException(`Only technician accounts can ${action}`);
        }
    }
    // [HR module creation flows, claude_prompt.txt] "Only users holding the
    // Owner or Admin role may create system roles. This must be enforced in
    // the backend, not only hidden in the UI." Checked by role NAME, same
    // pattern as isTechnician above -- this app has no separate "is this a
    // system-role-holder" flag to key off of instead.
    async isOwnerOrAdmin(userId) {
        const rows = await this.dataSource.query(`
      SELECT EXISTS (
        SELECT 1 FROM core.user_roles ur
        JOIN core.roles r ON r.id = ur.role_id
        WHERE ur.user_id = $1 AND r.name IN ('Owner', 'Admin')
      ) AS exists
      `, [userId]);
        return rows[0]?.exists ?? false;
    }
    async assertIsOwnerOrAdmin(userId, action) {
        if (!(await this.isOwnerOrAdmin(userId))) {
            throw new common_1.ForbiddenException(`Only Owner or Admin accounts can ${action}`);
        }
    }
};
exports.PermissionsService = PermissionsService;
exports.PermissionsService = PermissionsService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.DataSource])
], PermissionsService);
