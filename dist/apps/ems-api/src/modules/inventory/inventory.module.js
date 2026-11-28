"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.InventoryModule = void 0;
const common_1 = require("@nestjs/common");
const items_module_1 = require("./items/items.module");
const item_categories_module_1 = require("./item-categories/item-categories.module");
const units_module_1 = require("./units/units.module");
const brands_module_1 = require("./brands/brands.module");
const stock_balances_module_1 = require("./stock-balances/stock-balances.module");
const stock_ledger_module_1 = require("./stock-ledger/stock-ledger.module");
const requisitions_module_1 = require("./requisitions/requisitions.module");
const stock_reservations_module_1 = require("./stock-reservations/stock-reservations.module");
const item_lots_module_1 = require("./item-lots/item-lots.module");
const returns_module_1 = require("./returns/returns.module");
const sales_module_1 = require("./sales/sales.module");
const dashboard_module_1 = require("./dashboard/dashboard.module");
const request_expiry_module_1 = require("./request-expiry/request-expiry.module");
const uploads_module_1 = require("./uploads/uploads.module");
const supplier_lookup_module_1 = require("./supplier-lookup/supplier-lookup.module");
const stock_adjustments_module_1 = require("./stock-adjustments/stock-adjustments.module");
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2: BorrowingModule, StockOperationsModule,
// StockAdjustmentsModule, StockTransfersModule, PurchaseReceiptsModule,
// WarehousesModule, StockMovementModule, ItemEquivalentGroupModule,
// WarehouseLocationModule, ItemSuppliersModule, ItemUnitsModule,
// AddStockModule are all removed -- their tables were dropped in Round 1
// (1788534000000-InventoryRedesignDropLegacy and
// 1788536000000-InventoryRedesignLotsAndReceiving). See inventory_new.md
// for what this breaks elsewhere (job-parts' warehouse selector, a stale
// help-text string in procurement). The pre-Round-2 history of how each
// of these modules got here (merge steps 4a-4g, 6) is no longer relevant
// now that they're gone; dropped from this comment rather than left
// describing deleted code.
//
// ItemCategoryModule/UnitModule/BrandModule: unchanged, still read-only/
// CRUD over tables Round 1 didn't touch (or, for item-categories, already
// updated for its new shape -- see that module's own files).
// [Companies -> core migration, claude_prompt.txt] CompanyModule REMOVED
// from here entirely -- inventory.companies no longer exists; company
// data now lives in core.companies, served by the new top-level
// CompaniesModule (registered directly in AppModule, not nested here).
// StockBalancesModule/StockLedgerModule/
// RequisitionsModule/StockReservationsModule/ItemLotsModule: rewritten
// directly for the Round 1 schema (Step 2's own instruction -- "delete or
// rewrite them directly as the new design needs, with no plan to report
// beforehand").
//
// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"): ReturnsModule/SalesModule/DashboardModule are new
// (Tasks 1-3). RequestExpiryModule (Task 4) is the single shared
// expiry-on-read function, imported by requisitions/returns/sales/
// stock-reservations/stock-balances/dashboard -- each of those imports it
// directly, not re-exported from here.
let InventoryModule = class InventoryModule {
};
exports.InventoryModule = InventoryModule;
exports.InventoryModule = InventoryModule = __decorate([
    (0, common_1.Module)({
        imports: [
            items_module_1.InventoryItemModule,
            item_categories_module_1.ItemCategoryModule,
            units_module_1.UnitModule,
            brands_module_1.BrandModule,
            stock_balances_module_1.StockBalancesModule,
            stock_ledger_module_1.StockLedgerModule,
            requisitions_module_1.RequisitionsModule,
            stock_reservations_module_1.StockReservationsModule,
            item_lots_module_1.ItemLotsModule,
            returns_module_1.ReturnsModule,
            sales_module_1.SalesModule,
            dashboard_module_1.DashboardModule,
            request_expiry_module_1.RequestExpiryModule,
            uploads_module_1.InventoryUploadsModule,
            supplier_lookup_module_1.SupplierLookupModule,
            stock_adjustments_module_1.StockAdjustmentsModule,
        ],
    })
], InventoryModule);
