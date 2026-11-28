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
exports.Asset = void 0;
const typeorm_1 = require("typeorm");
// Maps to assets.assets in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let Asset = class Asset {
};
exports.Asset = Asset;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], Asset.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'name', type: 'text' }),
    __metadata("design:type", String)
], Asset.prototype, "name", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'asset_tag', type: 'text' }),
    __metadata("design:type", String)
], Asset.prototype, "assetTag", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'category', type: 'text' }),
    __metadata("design:type", String)
], Asset.prototype, "category", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'description', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Asset.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'serial_number', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Asset.prototype, "serialNumber", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'brand', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Asset.prototype, "brand", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'model', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Asset.prototype, "model", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'purchase_date', type: 'date', nullable: true }),
    __metadata("design:type", String)
], Asset.prototype, "purchaseDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'purchase_price', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], Asset.prototype, "purchasePrice", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'current_value', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], Asset.prototype, "currentValue", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'depreciation_rate', type: 'numeric', precision: 5, scale: 2, nullable: true }),
    __metadata("design:type", String)
], Asset.prototype, "depreciationRate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'location', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Asset.prototype, "location", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'assigned_to', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], Asset.prototype, "assignedTo", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], Asset.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'condition', type: 'varchar' }),
    __metadata("design:type", String)
], Asset.prototype, "condition", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'warranty_expiry', type: 'date', nullable: true }),
    __metadata("design:type", String)
], Asset.prototype, "warrantyExpiry", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Asset.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Asset.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Asset.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], Asset.prototype, "createdBy", void 0);
exports.Asset = Asset = __decorate([
    (0, typeorm_1.Entity)({ name: 'assets', schema: 'assets' })
], Asset);
