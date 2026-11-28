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
exports.Vessel = void 0;
const typeorm_1 = require("typeorm");
// claude_prompt.txt ("Phase 1 of a new ship-repair project system"), Task 1a:
// maps to projects.vessels (1788542000000-ProjectVessels).
//
// claude_prompt.txt ("Backend phase 2 of the ship-repair project system"),
// Part 1 File A(b)/Part 2: ownerName removed -- the owner name now lives on
// each project (one vessel has many projects/visits, each with its own
// owner name), not on the vessel itself.
let Vessel = class Vessel {
};
exports.Vessel = Vessel;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], Vessel.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'text' }),
    __metadata("design:type", String)
], Vessel.prototype, "name", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Vessel.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Vessel.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], Vessel.prototype, "createdBy", void 0);
exports.Vessel = Vessel = __decorate([
    (0, typeorm_1.Entity)({ name: 'vessels', schema: 'projects' })
], Vessel);
