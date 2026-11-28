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
exports.VehicleLog = void 0;
const typeorm_1 = require("typeorm");
// Maps to fleet.vehicle_logs in database/schema.sql. Child table with an independent lifecycle (no created_by column).
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let VehicleLog = class VehicleLog {
};
exports.VehicleLog = VehicleLog;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], VehicleLog.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'vehicle_id', type: 'uuid' }),
    __metadata("design:type", String)
], VehicleLog.prototype, "vehicleId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'type', type: 'varchar' }),
    __metadata("design:type", String)
], VehicleLog.prototype, "type", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'date', type: 'date' }),
    __metadata("design:type", String)
], VehicleLog.prototype, "date", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'odometer', type: 'int' }),
    __metadata("design:type", Number)
], VehicleLog.prototype, "odometer", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'description', type: 'text' }),
    __metadata("design:type", String)
], VehicleLog.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'cost', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], VehicleLog.prototype, "cost", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'litres', type: 'numeric', precision: 8, scale: 2, nullable: true }),
    __metadata("design:type", String)
], VehicleLog.prototype, "litres", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'price_per_litre', type: 'numeric', precision: 8, scale: 2, nullable: true }),
    __metadata("design:type", String)
], VehicleLog.prototype, "pricePerLitre", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'fuel_station', type: 'text', nullable: true }),
    __metadata("design:type", String)
], VehicleLog.prototype, "fuelStation", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'destination', type: 'text', nullable: true }),
    __metadata("design:type", String)
], VehicleLog.prototype, "destination", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'distance_km', type: 'numeric', precision: 8, scale: 2, nullable: true }),
    __metadata("design:type", String)
], VehicleLog.prototype, "distanceKm", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'driver_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], VehicleLog.prototype, "driverId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'purpose', type: 'text', nullable: true }),
    __metadata("design:type", String)
], VehicleLog.prototype, "purpose", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], VehicleLog.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], VehicleLog.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], VehicleLog.prototype, "updatedAt", void 0);
exports.VehicleLog = VehicleLog = __decorate([
    (0, typeorm_1.Entity)({ name: 'vehicle_logs', schema: 'fleet' })
], VehicleLog);
