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
exports.DeviceScan = void 0;
const typeorm_1 = require("typeorm");
let DeviceScan = class DeviceScan {
};
exports.DeviceScan = DeviceScan;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], DeviceScan.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'device_id', type: 'text' }),
    __metadata("design:type", String)
], DeviceScan.prototype, "deviceId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'machine_no', type: 'integer' }),
    __metadata("design:type", Number)
], DeviceScan.prototype, "machineNo", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'device_user_code', type: 'bigint' }),
    __metadata("design:type", String)
], DeviceScan.prototype, "deviceUserCode", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'user_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], DeviceScan.prototype, "teamMemberId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'scanned_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], DeviceScan.prototype, "scannedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'received_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], DeviceScan.prototype, "receivedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'work_date', type: 'date' }),
    __metadata("design:type", String)
], DeviceScan.prototype, "workDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'window_code', type: 'text', nullable: true }),
    __metadata("design:type", String)
], DeviceScan.prototype, "windowCode", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'counted', type: 'boolean' }),
    __metadata("design:type", Boolean)
], DeviceScan.prototype, "counted", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'not_counted_reason', type: 'text', nullable: true }),
    __metadata("design:type", String)
], DeviceScan.prototype, "notCountedReason", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'flag', type: 'text', nullable: true }),
    __metadata("design:type", String)
], DeviceScan.prototype, "flag", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'late_minutes', type: 'integer', nullable: true }),
    __metadata("design:type", Number)
], DeviceScan.prototype, "lateMinutes", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'early_leave_minutes', type: 'integer', nullable: true }),
    __metadata("design:type", Number)
], DeviceScan.prototype, "earlyLeaveMinutes", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'over_time', type: 'integer', nullable: true }),
    __metadata("design:type", Number)
], DeviceScan.prototype, "overTime", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], DeviceScan.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'source', type: 'varchar', length: 20 }),
    __metadata("design:type", String)
], DeviceScan.prototype, "source", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'client_request_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], DeviceScan.prototype, "clientRequestId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'latitude', type: 'double precision', nullable: true }),
    __metadata("design:type", Number)
], DeviceScan.prototype, "latitude", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'longitude', type: 'double precision', nullable: true }),
    __metadata("design:type", Number)
], DeviceScan.prototype, "longitude", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'accuracy', type: 'double precision', nullable: true }),
    __metadata("design:type", Number)
], DeviceScan.prototype, "accuracy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'photo_storage_key', type: 'text', nullable: true }),
    __metadata("design:type", String)
], DeviceScan.prototype, "photoStorageKey", void 0);
exports.DeviceScan = DeviceScan = __decorate([
    (0, typeorm_1.Entity)({ name: 'device_scans', schema: 'hr' }),
    (0, typeorm_1.Index)(['deviceId', 'deviceUserCode', 'scannedAt'], { unique: true })
], DeviceScan);
