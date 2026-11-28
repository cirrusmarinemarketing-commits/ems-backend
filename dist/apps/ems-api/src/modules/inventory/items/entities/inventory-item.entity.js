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
Object.defineProperty(exports, "__esModule", { value: true });
exports.InventoryItem = exports.ReturnPolicy = void 0;
const typeorm_1 = require("typeorm");
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 3: maps to the Round 1 "part" master shape of
// inventory.items (1788535000000-InventoryRedesignPartMaster). The
// previous version of this entity (part_name/part_no/item_type/barcode/
// unit_cost/tax_rate/reorder_point/is_active/notes/tracking_type/
// equivalent_group_id) matched the pre-redesign schema, now dropped.
//
// unit_id (uuid, NOT NULL, FK -> inventory.units) is restored per Round 2
// Step 0 -- Unit is still an open decision, not a decision to remove the
// column; kept here exactly as it already was before Round 1.
var ReturnPolicy;
(function (ReturnPolicy) {
    ReturnPolicy["FULL"] = "full";
    ReturnPolicy["PARTIAL"] = "partial";
    ReturnPolicy["NONE"] = "none";
})(ReturnPolicy || (exports.ReturnPolicy = ReturnPolicy = {}));
let InventoryItem = class InventoryItem {
};
exports.InventoryItem = InventoryItem;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], InventoryItem.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'description', type: 'text' }),
    __metadata("design:type", String)
], InventoryItem.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'part_code', type: 'text' }),
    __metadata("design:type", String)
], InventoryItem.prototype, "partCode", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'stock_code', type: 'text' }),
    __metadata("design:type", String)
], InventoryItem.prototype, "stockCode", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'unit_price', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], InventoryItem.prototype, "unitPrice", void 0);
__decorate([
    (0, typeorm_1.Column)({
        name: 'return_policy',
        type: 'enum',
        enum: ReturnPolicy,
        enumName: 'return_policy',
    }),
    __metadata("design:type", String)
], InventoryItem.prototype, "returnPolicy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'image_path', type: 'text', nullable: true }),
    __metadata("design:type", String)
], InventoryItem.prototype, "imagePath", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'brand_id', type: 'uuid' }),
    __metadata("design:type", String)
], InventoryItem.prototype, "brandId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'category_id', type: 'uuid' }),
    __metadata("design:type", String)
], InventoryItem.prototype, "categoryId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'company_id', type: 'uuid' }),
    __metadata("design:type", String)
], InventoryItem.prototype, "companyId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'unit_id', type: 'uuid' }),
    __metadata("design:type", String)
], InventoryItem.prototype, "unitId", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], InventoryItem.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], InventoryItem.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], InventoryItem.prototype, "createdBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'updated_by', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], InventoryItem.prototype, "updatedBy", void 0);
exports.InventoryItem = InventoryItem = __decorate([
    (0, typeorm_1.Entity)({ name: 'items', schema: 'inventory' })
], InventoryItem);
