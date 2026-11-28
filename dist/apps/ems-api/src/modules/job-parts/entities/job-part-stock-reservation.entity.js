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
exports.JobPartStockReservation = void 0;
const typeorm_1 = require("typeorm");
// Maps to operations.job_part_stock_reservations (migration_job_part_stock_
// reservations_link.sql). A 1-to-many join: one job_parts row can back onto
// several inventory.stock_reservations rows at once, because inventory_
// sys's POST /stock-reservations auto-splits across lots via FIFO when one
// lot alone can't cover the requested quantity. stock_reservation_id is a
// SOFT reference (plain uuid, no FK) -- the referenced row lives in
// inventory.stock_reservations, owned and exclusively written by
// inventory_sys, not this service. Rows here are deleted once their
// reservation is successfully consumed/released (see job-parts.service.ts)
// -- this table tracks only currently-active links, not permanent history;
// the reservation's own lifecycle history lives in inventory_sys.
let JobPartStockReservation = class JobPartStockReservation {
};
exports.JobPartStockReservation = JobPartStockReservation;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], JobPartStockReservation.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'job_part_id', type: 'uuid' }),
    __metadata("design:type", String)
], JobPartStockReservation.prototype, "jobPartId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'stock_reservation_id', type: 'uuid' }),
    __metadata("design:type", String)
], JobPartStockReservation.prototype, "stockReservationId", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], JobPartStockReservation.prototype, "createdAt", void 0);
exports.JobPartStockReservation = JobPartStockReservation = __decorate([
    (0, typeorm_1.Entity)({ name: 'job_part_stock_reservations', schema: 'operations' })
], JobPartStockReservation);
