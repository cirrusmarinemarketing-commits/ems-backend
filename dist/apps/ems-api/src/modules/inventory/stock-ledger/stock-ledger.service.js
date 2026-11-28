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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.StockLedgerService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const stock_ledger_entity_1 = require("./entities/stock-ledger.entity");
const attach_user_name_util_1 = require("../../../common/attach-user-name.util");
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: rewritten over the Round 1 inventory.stock_ledger
// (partId/movementType filters, same pagination shape as before).
let StockLedgerService = class StockLedgerService {
    constructor(repository) {
        this.repository = repository;
    }
    // claude_prompt.txt ("Round 8"), Task 1: "add the person's name to the
    // stock ledger responses as a read-only lookup, reusing the same
    // shared name-lookup utility the request endpoints already use. Keep
    // the raw id in the response too." attachUserNames() is that same
    // utility (common/attach-user-name.util.ts); nothing else about these
    // two endpoints changed.
    async findAll(query) {
        const page = query.page ?? 1;
        const limit = query.limit ?? 20;
        const where = {};
        if (query.partId)
            where.partId = query.partId;
        if (query.movementType)
            where.movementType = query.movementType;
        const [data, total] = await this.repository.findAndCount({
            where,
            order: { createdAt: 'DESC' },
            skip: (page - 1) * limit,
            take: limit,
        });
        await (0, attach_user_name_util_1.attachUserNames)(this.repository.manager, data, (r) => r.actor, (r, name) => (r.actorName = name));
        return {
            data,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        };
    }
    async findOne(id) {
        const ledger = await this.repository.findOne({ where: { id } });
        if (!ledger)
            throw new common_1.NotFoundException(`Stock ledger ${id} not found`);
        await (0, attach_user_name_util_1.attachUserNames)(this.repository.manager, [ledger], (r) => r.actor, (r, name) => (r.actorName = name));
        return ledger;
    }
};
exports.StockLedgerService = StockLedgerService;
exports.StockLedgerService = StockLedgerService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(stock_ledger_entity_1.StockLedger)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], StockLedgerService);
