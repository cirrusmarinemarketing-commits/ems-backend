import { Module } from '@nestjs/common';
import { SupplierModule } from './suppliers/suppliers.module';
import { QuoteRequestModule } from './quote-requests/quote-requests.module';
import { QuoteRequestLineModule } from './quote-request-lines/quote-request-lines.module';
import { SupplierQuoteModule } from './supplier-quotes/supplier-quotes.module';
import { SupplierQuoteLineModule } from './supplier-quote-lines/supplier-quote-lines.module';
import { PurchaseOrderModule } from './purchase-orders/purchase-orders.module';
import { PurchaseOrderLineModule } from './purchase-order-lines/purchase-order-lines.module';

@Module({
  imports: [
    SupplierModule,
    QuoteRequestModule,
    QuoteRequestLineModule,
    SupplierQuoteModule,
    SupplierQuoteLineModule,
    PurchaseOrderModule,
    PurchaseOrderLineModule,
  ],
})
export class ProcurementModule {}
