"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.StockReservationsModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const stock_reservation_entity_1 = require("./entities/stock-reservation.entity");
const stock_reservations_controller_1 = require("./stock-reservations.controller");
const stock_reservations_service_1 = require("./stock-reservations.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
const request_expiry_module_1 = require("../request-expiry/request-expiry.module");
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: InventoryItem removed -- the read-only service no
// longer validates against it directly (part_id's own FK already
// enforces this at the database level). job-parts.module.ts still imports
// this module for StockReservationsService's old create/release/consume
// methods, which no longer exist -- a known break, see inventory_new.md.
let StockReservationsModule = class StockReservationsModule {
};
exports.StockReservationsModule = StockReservationsModule;
exports.StockReservationsModule = StockReservationsModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([stock_reservation_entity_1.StockReservation, user_entity_1.User]), auth_module_1.AuthModule, request_expiry_module_1.RequestExpiryModule],
        controllers: [stock_reservations_controller_1.StockReservationsController],
        providers: [stock_reservations_service_1.StockReservationsService],
        exports: [stock_reservations_service_1.StockReservationsService],
    })
], StockReservationsModule);
