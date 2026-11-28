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
exports.ReturnLine = void 0;
const typeorm_1 = require("typeorm");
// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 1: maps to the Round 1 inventory.return_lines.
// requisitionLineId, not partId -- a return is always against a specific
// previously-issued requisition line, which is where the return-policy
// (full/partial/none) and cumulative-quantity checks are evaluated, at
// approval time, by the existing Round 1 trigger
// (inventory.returns_on_status_change). "The returner's own requisitions"
// is enforced at insert time by another existing Round 1 trigger
// (inventory.return_lines_check_ownership) -- not duplicated here.
let ReturnLine = class ReturnLine {
};
exports.ReturnLine = ReturnLine;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], ReturnLine.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'return_id', type: 'uuid' }),
    __metadata("design:type", String)
], ReturnLine.prototype, "returnId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'requisition_line_id', type: 'uuid' }),
    __metadata("design:type", String)
], ReturnLine.prototype, "requisitionLineId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 }),
    __metadata("design:type", String)
], ReturnLine.prototype, "quantity", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], ReturnLine.prototype, "createdAt", void 0);
exports.ReturnLine = ReturnLine = __decorate([
    (0, typeorm_1.Entity)({ name: 'return_lines', schema: 'inventory' })
], ReturnLine);
