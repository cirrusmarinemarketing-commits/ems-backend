import { Module } from '@nestjs/common';
import { InventoryItemModule } from './items/items.module';
import { ItemCategoryModule } from './item-categories/item-categories.module';
import { UnitModule } from './units/units.module';
import { BrandModule } from './brands/brands.module';
import { StockBalancesModule } from './stock-balances/stock-balances.module';
import { StockLedgerModule } from './stock-ledger/stock-ledger.module';
import { RequisitionsModule } from './requisitions/requisitions.module';
import { StockReservationsModule } from './stock-reservations/stock-reservations.module';
import { ItemLotsModule } from './item-lots/item-lots.module';
import { ReturnsModule } from './returns/returns.module';
import { SalesModule } from './sales/sales.module';
import { InvoicesModule } from './invoices/invoices.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { RequestExpiryModule } from './request-expiry/request-expiry.module';
import { InventoryUploadsModule } from './uploads/uploads.module';
import { SupplierLookupModule } from './supplier-lookup/supplier-lookup.module';
import { StockAdjustmentsModule } from './stock-adjustments/stock-adjustments.module';
import { LowStockAlertsModule } from './low-stock-alerts/low-stock-alerts.module';
import { DamagedItemsModule } from './damaged-items/damaged-items.module';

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
@Module({
  imports: [
    InventoryItemModule,
    ItemCategoryModule,
    UnitModule,
    BrandModule,
    StockBalancesModule,
    StockLedgerModule,
    RequisitionsModule,
    StockReservationsModule,
    ItemLotsModule,
    ReturnsModule,
    SalesModule,
    // claude_prompt.txt ("Align stock_invoices with the stock-system
    // form..."): new module, sibling of SalesModule -- stock_invoices.invoices
    // is a separate document from inventory.sales, with its own routes,
    // entities and permission codes (section 2/3 of that task).
    InvoicesModule,
    DashboardModule,
    RequestExpiryModule,
    InventoryUploadsModule,
    SupplierLookupModule,
    StockAdjustmentsModule,
    // claude_prompt.txt ("v235 -- Low-Stock Email Alerts Implementation"):
    // new module, same sibling-of-DashboardModule placement as every
    // other self-contained Inventory feature registered here.
    LowStockAlertsModule,
    // claude_prompt.txt ("v232 -- Phase 1 Verification + Phase 2 Backend
    // Workflow Implementation"): same sibling-module placement as
    // LowStockAlertsModule immediately above -- another self-contained
    // new feature, not folded into ReturnsModule despite being an
    // extension of the returns workflow (its own controller routes,
    // entities, and permission warranted a dedicated module, same
    // reasoning that gave low-stock-alerts its own module rather than
    // folding it into StockBalancesModule).
    DamagedItemsModule,
  ],
})
export class InventoryModule {}
