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
exports.ReceivePurchaseOrderLineDto = void 0;
const class_validator_1 = require("class-validator");
// The new CUMULATIVE total received quantity (not a delta) -- mirrors the
// column directly: "0 -> 4" then "4 -> 10" are two separate calls each
// carrying the new running total, exactly like the DB-level examples in
// DATABASE_V3.md §29/§12. procurement.guard_po_line_receiving computes the
// delta itself (NEW.quantity_received - OLD.quantity_received) and rejects
// anything that isn't a monotonic, non-over-receiving increase.
class ReceivePurchaseOrderLineDto {
}
exports.ReceivePurchaseOrderLineDto = ReceivePurchaseOrderLineDto;
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], ReceivePurchaseOrderLineDto.prototype, "quantityReceived", void 0);
