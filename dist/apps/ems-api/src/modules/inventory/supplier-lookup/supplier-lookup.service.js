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
exports.SupplierLookupService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
// claude_prompt.txt ("Round 10: Lots and suppliers"), Task 3: "Supplier
// lookup for the picker... from procurement.suppliers. Do not change the
// procurement module or its data." Read-only raw SQL against that
// table -- nothing in the procurement module itself is imported or
// touched, the same way dashboard.service.ts already reads core.users
// directly without importing anything from user-access.
let SupplierLookupService = class SupplierLookupService {
    constructor(dataSource) {
        this.dataSource = dataSource;
    }
    async findAll(query) {
        const page = query.page ?? 1;
        const limit = query.limit ?? 20;
        const search = query.search;
        const whereClause = search
            ? `WHERE status = 'active' AND (name ILIKE $1 OR abbreviation ILIKE $1)`
            : `WHERE status = 'active'`;
        const searchParam = search ? [`%${search}%`] : [];
        const countRows = await this.dataSource.query(`SELECT COUNT(*)::text AS count FROM procurement.suppliers ${whereClause}`, searchParam);
        const total = Number(countRows[0].count);
        const limitParamIndex = searchParam.length + 1;
        const offsetParamIndex = searchParam.length + 2;
        const data = await this.dataSource.query(`
      SELECT id, name, abbreviation
      FROM procurement.suppliers
      ${whereClause}
      ORDER BY name
      LIMIT $${limitParamIndex} OFFSET $${offsetParamIndex}
      `, [...searchParam, limit, (page - 1) * limit]);
        return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
    }
};
exports.SupplierLookupService = SupplierLookupService;
exports.SupplierLookupService = SupplierLookupService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.DataSource])
], SupplierLookupService);
