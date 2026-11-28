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
exports.CreateInventoryItemDto = void 0;
const class_validator_1 = require("class-validator");
const is_uuid_like_1 = require("../../../../common/is-uuid-like");
const inventory_item_entity_1 = require("../entities/inventory-item.entity");
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 3: fields match the Round 1 "part" master shape.
// stockCode is never accepted here -- it is computed server-side by
// inventory.items_set_stock_code(). unitId stays required, matching the
// DB's own restored NOT NULL constraint (Round 2 Step 0); Unit itself is
// still an open decision, not decided here.
//
// partCode: claude_prompt.txt (Round 1) -- "must not contain -, spaces or
// special characters... Lowercase is converted to uppercase
// automatically, and the backend validates again." The character-set
// check happens here (accepts either case, since the database trigger
// does the actual uppercase normalization); the DB's own
// chk_items_part_code_format CHECK is the final, authoritative
// upper-case-only enforcement.
class CreateInventoryItemDto {
}
exports.CreateInventoryItemDto = CreateInventoryItemDto;
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateInventoryItemDto.prototype, "description", void 0);
__decorate([
    (0, class_validator_1.Matches)(/^[A-Za-z0-9]+$/, {
        message: 'partCode must contain only letters and numbers (no dashes, spaces, or special characters)',
    }),
    __metadata("design:type", String)
], CreateInventoryItemDto.prototype, "partCode", void 0);
__decorate([
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateInventoryItemDto.prototype, "brandId", void 0);
__decorate([
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateInventoryItemDto.prototype, "categoryId", void 0);
__decorate([
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateInventoryItemDto.prototype, "unitId", void 0);
__decorate([
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateInventoryItemDto.prototype, "companyId", void 0);
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], CreateInventoryItemDto.prototype, "unitPrice", void 0);
__decorate([
    (0, class_validator_1.IsEnum)(inventory_item_entity_1.ReturnPolicy),
    __metadata("design:type", String)
], CreateInventoryItemDto.prototype, "returnPolicy", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateInventoryItemDto.prototype, "imagePath", void 0);
__decorate([
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateInventoryItemDto.prototype, "createdBy", void 0);
