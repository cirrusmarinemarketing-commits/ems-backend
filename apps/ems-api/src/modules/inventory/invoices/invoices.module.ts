import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StockInvoice } from './entities/stock-invoice.entity';
import { StockInvoiceLine } from './entities/stock-invoice-line.entity';
import { StockInvoiceLineCost } from './entities/stock-invoice-line-cost.entity';
import { StockInvoiceRejection } from './entities/stock-invoice-rejection.entity';
import { InventoryItem } from '../items/entities/inventory-item.entity';
import { Unit } from '../units/entities/unit.entity';
import { InvoicesController } from './invoices.controller';
import { InvoicesService } from './invoices.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

// claude_prompt.txt ("Align stock_invoices with the stock-system form...").
// Same shape as sales.module.ts: TypeOrmModule.forFeature for every entity
// this module touches, AuthModule for JwtAuthGuard/PermissionGuard. No
// RequestExpiryModule import -- that service only expires
// inventory.sales/requisitions rows directly; it is not asked for here,
// and stock_invoices has its own, separate lifecycle.
@Module({
  imports: [
    TypeOrmModule.forFeature([StockInvoice, StockInvoiceLine, StockInvoiceLineCost, StockInvoiceRejection, InventoryItem, Unit, User]),
    AuthModule,
  ],
  controllers: [InvoicesController],
  providers: [InvoicesService],
  exports: [InvoicesService],
})
export class InvoicesModule {}
