"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.StockLedgerModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const stock_ledger_entity_1 = require("./entities/stock-ledger.entity");
const stock_ledger_controller_1 = require("./stock-ledger.controller");
const stock_ledger_service_1 = require("./stock-ledger.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: StockMovement (stock-movements module, removed)
// replaced by the new StockLedger entity over Round 1's own
// inventory.stock_ledger.
let StockLedgerModule = class StockLedgerModule {
};
exports.StockLedgerModule = StockLedgerModule;
exports.StockLedgerModule = StockLedgerModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([stock_ledger_entity_1.StockLedger, user_entity_1.User]), auth_module_1.AuthModule],
        controllers: [stock_ledger_controller_1.StockLedgerController],
        providers: [stock_ledger_service_1.StockLedgerService],
        exports: [stock_ledger_service_1.StockLedgerService],
    })
], StockLedgerModule);
