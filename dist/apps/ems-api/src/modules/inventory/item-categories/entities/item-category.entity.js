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
exports.ItemCategory = void 0;
const typeorm_1 = require("typeorm");
// Maps to inventory.item_categories. [Merge step 6] Extended from the
// read-only v62 port (id/name/parentId/description/createdAt only) to add
// `code` (unique at the DB level, uq_item_categories_code -- feeds
// inventory.items_set_barcode()) and the real parent/children
// self-relations -- inventory_sys/frontend's own Categories.tsx reads
// `category.parent.name` directly (confirmed live), so findAll()/findOne()
// must actually return it, not just the flat parentId.
//
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 3: `description` column removed (dropped in Round 1 --
// the long description text now lives in `name`, e.g. "Electrical &
// Electronic Systems"; confirmed still stored, just under this column,
// per Round 2 Step 0's explicit check). `abbreviation` added (new in
// Round 1, e.g. "Elec"). `code` is now NOT NULL with its own UNIQUE
// constraint (tightened in Round 1); `parent_id` stays exactly as before
// (restored, Round 2 Step 0).
let ItemCategory = class ItemCategory {
};
exports.ItemCategory = ItemCategory;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], ItemCategory.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'name', type: 'text' }),
    __metadata("design:type", String)
], ItemCategory.prototype, "name", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'parent_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], ItemCategory.prototype, "parentId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'abbreviation', type: 'text' }),
    __metadata("design:type", String)
], ItemCategory.prototype, "abbreviation", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'text' }),
    __metadata("design:type", String)
], ItemCategory.prototype, "code", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], ItemCategory.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.ManyToOne)(() => ItemCategory, (category) => category.children, { nullable: true }),
    (0, typeorm_1.JoinColumn)({ name: 'parent_id' }),
    __metadata("design:type", ItemCategory)
], ItemCategory.prototype, "parent", void 0);
__decorate([
    (0, typeorm_1.OneToMany)(() => ItemCategory, (category) => category.parent),
    __metadata("design:type", Array)
], ItemCategory.prototype, "children", void 0);
exports.ItemCategory = ItemCategory = __decorate([
    (0, typeorm_1.Entity)({ name: 'item_categories', schema: 'inventory' })
], ItemCategory);
