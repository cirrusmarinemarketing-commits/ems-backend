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
exports.CreateWorkOrderDto = exports.WorkOrderStatus = exports.WorkOrderPriority = exports.JobSystem = exports.WorkOrderType = void 0;
const class_validator_1 = require("class-validator");
const is_uuid_like_1 = require("../../../common/is-uuid-like");
var WorkOrderType;
(function (WorkOrderType) {
    WorkOrderType["MAINTENANCE"] = "maintenance";
    WorkOrderType["REPAIR"] = "repair";
    WorkOrderType["INSPECTION"] = "inspection";
    WorkOrderType["INSTALLATION"] = "installation";
    WorkOrderType["OTHER"] = "other";
    WorkOrderType["SERVICE"] = "service";
    WorkOrderType["REBUILD"] = "rebuild";
    WorkOrderType["ADDITIONAL_WORK"] = "additional_work";
})(WorkOrderType || (exports.WorkOrderType = WorkOrderType = {}));
var JobSystem;
(function (JobSystem) {
    JobSystem["OTHERS"] = "others";
    JobSystem["ELECTRICAL_ELECTRONIC"] = "electrical_electronic";
    JobSystem["GENERATOR_POWER"] = "generator_power";
    JobSystem["WATER_MAKER"] = "water_maker";
    JobSystem["PLUMBING"] = "plumbing";
    JobSystem["COOLING"] = "cooling";
    JobSystem["CLEANING"] = "cleaning";
    JobSystem["ENGINE_ROOM_PUMPS_AUXILIARY"] = "engine_room_pumps_auxiliary";
})(JobSystem || (exports.JobSystem = JobSystem = {}));
var WorkOrderPriority;
(function (WorkOrderPriority) {
    WorkOrderPriority["LOW"] = "low";
    WorkOrderPriority["MEDIUM"] = "medium";
    WorkOrderPriority["HIGH"] = "high";
    WorkOrderPriority["URGENT"] = "urgent";
})(WorkOrderPriority || (exports.WorkOrderPriority = WorkOrderPriority = {}));
var WorkOrderStatus;
(function (WorkOrderStatus) {
    WorkOrderStatus["OPEN"] = "open";
    WorkOrderStatus["IN_PROGRESS"] = "in_progress";
    WorkOrderStatus["ON_HOLD"] = "on_hold";
    WorkOrderStatus["COMPLETED"] = "completed";
    WorkOrderStatus["CANCELLED"] = "cancelled";
})(WorkOrderStatus || (exports.WorkOrderStatus = WorkOrderStatus = {}));
class CreateWorkOrderDto {
}
exports.CreateWorkOrderDto = CreateWorkOrderDto;
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateWorkOrderDto.prototype, "number", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateWorkOrderDto.prototype, "title", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateWorkOrderDto.prototype, "description", void 0);
__decorate([
    (0, class_validator_1.IsEnum)(WorkOrderType),
    __metadata("design:type", String)
], CreateWorkOrderDto.prototype, "type", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null && v !== undefined),
    (0, class_validator_1.IsEnum)(JobSystem),
    __metadata("design:type", String)
], CreateWorkOrderDto.prototype, "jobSystem", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(WorkOrderPriority),
    __metadata("design:type", String)
], CreateWorkOrderDto.prototype, "priority", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(WorkOrderStatus),
    __metadata("design:type", String)
], CreateWorkOrderDto.prototype, "status", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateWorkOrderDto.prototype, "assetId", void 0);
__decorate([
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateWorkOrderDto.prototype, "projectId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateWorkOrderDto.prototype, "assignedTo", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, is_uuid_like_1.IsUuidLike)({ each: true }),
    __metadata("design:type", Array)
], CreateWorkOrderDto.prototype, "technicianIds", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateWorkOrderDto.prototype, "requestedBy", void 0);
__decorate([
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], CreateWorkOrderDto.prototype, "scheduleStart", void 0);
__decorate([
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], CreateWorkOrderDto.prototype, "scheduleEnd", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], CreateWorkOrderDto.prototype, "billable", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], CreateWorkOrderDto.prototype, "completedDate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    __metadata("design:type", Number)
], CreateWorkOrderDto.prototype, "estimatedHours", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    __metadata("design:type", Number)
], CreateWorkOrderDto.prototype, "actualHours", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    __metadata("design:type", Number)
], CreateWorkOrderDto.prototype, "estimatedCost", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateWorkOrderDto.prototype, "notes", void 0);
__decorate([
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateWorkOrderDto.prototype, "createdBy", void 0);
