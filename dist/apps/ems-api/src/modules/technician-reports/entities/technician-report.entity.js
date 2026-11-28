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
exports.TechnicianReport = void 0;
const typeorm_1 = require("typeorm");
// Maps to operations.technician_reports in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let TechnicianReport = class TechnicianReport {
};
exports.TechnicianReport = TechnicianReport;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], TechnicianReport.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'report_number', type: 'text' }),
    __metadata("design:type", String)
], TechnicianReport.prototype, "reportNumber", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'date', type: 'timestamptz' }),
    __metadata("design:type", Date)
], TechnicianReport.prototype, "date", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'technician_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], TechnicianReport.prototype, "technicianId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'project_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], TechnicianReport.prototype, "projectId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'work_order_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], TechnicianReport.prototype, "workOrderId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'scheduled_job_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], TechnicianReport.prototype, "scheduledJobId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'work_session_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], TechnicianReport.prototype, "workSessionId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'invoice_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], TechnicianReport.prototype, "invoiceId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'external_invoice_reference', type: 'text', nullable: true }),
    __metadata("design:type", String)
], TechnicianReport.prototype, "externalInvoiceReference", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'work_description', type: 'text' }),
    __metadata("design:type", String)
], TechnicianReport.prototype, "workDescription", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'work_type', type: 'varchar', nullable: true }),
    __metadata("design:type", String)
], TechnicianReport.prototype, "workType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'location', type: 'text', nullable: true }),
    __metadata("design:type", String)
], TechnicianReport.prototype, "location", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'start_time', type: 'timestamptz' }),
    __metadata("design:type", Date)
], TechnicianReport.prototype, "startTime", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'end_time', type: 'timestamptz' }),
    __metadata("design:type", Date)
], TechnicianReport.prototype, "endTime", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'hours_worked', type: 'numeric', precision: 6, scale: 2, nullable: true }),
    __metadata("design:type", String)
], TechnicianReport.prototype, "hoursWorked", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'overtime_hours', type: 'numeric', precision: 6, scale: 2, nullable: true }),
    __metadata("design:type", String)
], TechnicianReport.prototype, "overtimeHours", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'total_parts_cost', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], TechnicianReport.prototype, "totalPartsCost", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'labor_rate', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], TechnicianReport.prototype, "laborRate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'labor_cost', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], TechnicianReport.prototype, "laborCost", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'total_cost', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], TechnicianReport.prototype, "totalCost", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'total_customer_parts_price', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], TechnicianReport.prototype, "totalCustomerPartsPrice", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'photos', type: 'jsonb' }),
    __metadata("design:type", Object)
], TechnicianReport.prototype, "photos", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'customer_name', type: 'text', nullable: true }),
    __metadata("design:type", String)
], TechnicianReport.prototype, "customerName", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], TechnicianReport.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'report_kind', type: 'varchar' }),
    __metadata("design:type", String)
], TechnicianReport.prototype, "reportKind", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'journal_entry_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], TechnicianReport.prototype, "journalEntryId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'auto_generated', type: 'boolean' }),
    __metadata("design:type", Boolean)
], TechnicianReport.prototype, "autoGenerated", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], TechnicianReport.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], TechnicianReport.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], TechnicianReport.prototype, "createdBy", void 0);
exports.TechnicianReport = TechnicianReport = __decorate([
    (0, typeorm_1.Entity)({ name: 'technician_reports', schema: 'operations' })
], TechnicianReport);
