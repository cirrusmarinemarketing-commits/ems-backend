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
exports.Vehicle = void 0;
const typeorm_1 = require("typeorm");
// Maps to fleet.vehicles in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let Vehicle = class Vehicle {
};
exports.Vehicle = Vehicle;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], Vehicle.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'registration_number', type: 'text' }),
    __metadata("design:type", String)
], Vehicle.prototype, "registrationNumber", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'make', type: 'text' }),
    __metadata("design:type", String)
], Vehicle.prototype, "make", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'model', type: 'text' }),
    __metadata("design:type", String)
], Vehicle.prototype, "model", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'year', type: 'int' }),
    __metadata("design:type", Number)
], Vehicle.prototype, "year", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'color', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Vehicle.prototype, "color", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'vin', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Vehicle.prototype, "vin", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'fuel_type', type: 'varchar' }),
    __metadata("design:type", String)
], Vehicle.prototype, "fuelType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], Vehicle.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'assigned_driver_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], Vehicle.prototype, "assignedDriverId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'odometer', type: 'int' }),
    __metadata("design:type", Number)
], Vehicle.prototype, "odometer", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'purchase_date', type: 'date', nullable: true }),
    __metadata("design:type", String)
], Vehicle.prototype, "purchaseDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'purchase_cost', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], Vehicle.prototype, "purchaseCost", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'insurance_expiry', type: 'date', nullable: true }),
    __metadata("design:type", String)
], Vehicle.prototype, "insuranceExpiry", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'road_tax_expiry', type: 'date', nullable: true }),
    __metadata("design:type", String)
], Vehicle.prototype, "roadTaxExpiry", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'inspection_expiry', type: 'date', nullable: true }),
    __metadata("design:type", String)
], Vehicle.prototype, "inspectionExpiry", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'next_service_due', type: 'date', nullable: true }),
    __metadata("design:type", String)
], Vehicle.prototype, "nextServiceDue", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'next_service_odometer', type: 'int', nullable: true }),
    __metadata("design:type", Number)
], Vehicle.prototype, "nextServiceOdometer", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Vehicle.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'image_url', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Vehicle.prototype, "imageUrl", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Vehicle.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Vehicle.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], Vehicle.prototype, "createdBy", void 0);
exports.Vehicle = Vehicle = __decorate([
    (0, typeorm_1.Entity)({ name: 'vehicles', schema: 'fleet' })
], Vehicle);
