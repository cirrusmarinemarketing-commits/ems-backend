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
exports.CreateVesselDto = void 0;
const class_validator_1 = require("class-validator");
// claude_prompt.txt ("Backend phase 2 of the ship-repair project system"),
// Part 2: ownerName removed (now lives on Project, see create-project.dto.ts);
// createdBy removed from the body -- VesselsController now resolves it from
// the authenticated caller (@CurrentUser()), never trusted from the client.
//
// claude_prompt.txt ("Reject empty names on the NEW DTOs only"): @IsNotEmpty()
// added -- v5's test found POST {name:""} succeeded. Legacy CreateProjectDto/
// UpdateProjectDto are deliberately NOT touched by this same fix.
class CreateVesselDto {
}
exports.CreateVesselDto = CreateVesselDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    __metadata("design:type", String)
], CreateVesselDto.prototype, "name", void 0);
