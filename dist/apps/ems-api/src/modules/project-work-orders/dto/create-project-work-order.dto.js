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
exports.CreateProjectWorkOrderDto = void 0;
const class_validator_1 = require("class-validator");
const is_uuid_like_1 = require("../../../common/is-uuid-like");
const create_work_order_dto_1 = require("../../work-orders/dto/create-work-order.dto");
// claude_prompt.txt ("Backend phase 2 of the ship-repair project system"),
// Part 2, item 2: "Create body: title, description, workTypeId, priority,
// status, scheduleStart, scheduleEnd, billable, notes, technicianIds. Do
// NOT accept number, type, createdBy or projectId in the body." projectId
// comes from the URL path, createdBy from the authenticated caller,
// number from the DB sequence, type is always 'other' -- none of those
// four fields exist on this DTO at all.
class CreateProjectWorkOrderDto {
}
exports.CreateProjectWorkOrderDto = CreateProjectWorkOrderDto;
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateProjectWorkOrderDto.prototype, "title", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateProjectWorkOrderDto.prototype, "description", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateProjectWorkOrderDto.prototype, "workTypeId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(create_work_order_dto_1.WorkOrderPriority),
    __metadata("design:type", String)
], CreateProjectWorkOrderDto.prototype, "priority", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(create_work_order_dto_1.WorkOrderStatus),
    __metadata("design:type", String)
], CreateProjectWorkOrderDto.prototype, "status", void 0);
__decorate([
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], CreateProjectWorkOrderDto.prototype, "scheduleStart", void 0);
__decorate([
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], CreateProjectWorkOrderDto.prototype, "scheduleEnd", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], CreateProjectWorkOrderDto.prototype, "billable", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateProjectWorkOrderDto.prototype, "notes", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, is_uuid_like_1.IsUuidLike)({ each: true }),
    __metadata("design:type", Array)
], CreateProjectWorkOrderDto.prototype, "technicianIds", void 0);
