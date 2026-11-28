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
exports.ToolCheckout = void 0;
const typeorm_1 = require("typeorm");
// Maps to assets.tool_checkouts in database/schema.sql. Child table with an independent lifecycle (no created_by column).
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let ToolCheckout = class ToolCheckout {
};
exports.ToolCheckout = ToolCheckout;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], ToolCheckout.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'tool_id', type: 'uuid' }),
    __metadata("design:type", String)
], ToolCheckout.prototype, "toolId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'borrower_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], ToolCheckout.prototype, "borrowerId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'issued_by_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], ToolCheckout.prototype, "issuedById", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'checked_out_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], ToolCheckout.prototype, "checkedOutAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'expected_return_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], ToolCheckout.prototype, "expectedReturnAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'returned_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], ToolCheckout.prototype, "returnedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'return_notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], ToolCheckout.prototype, "returnNotes", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'project_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], ToolCheckout.prototype, "projectId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], ToolCheckout.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], ToolCheckout.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], ToolCheckout.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], ToolCheckout.prototype, "updatedAt", void 0);
exports.ToolCheckout = ToolCheckout = __decorate([
    (0, typeorm_1.Entity)({ name: 'tool_checkouts', schema: 'assets' })
], ToolCheckout);
