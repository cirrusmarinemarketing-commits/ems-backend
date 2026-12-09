import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Requisition } from './entities/requisition.entity';
import { RequisitionLine } from './entities/requisition-line.entity';
import { InventoryItem } from '../items/entities/inventory-item.entity';
import { RequisitionsController } from './requisitions.controller';
import { RequisitionsService } from './requisitions.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';
import { RequestExpiryModule } from '../request-expiry/request-expiry.module';
import { WorkOrder } from '../../work-orders/entities/work-order.entity';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: Warehouse/StockBalance removed -- no warehouse
// concept, and stock_balances is now the Round 1 views, queried directly
// by the stock-balances module, not needed here.
@Module({
  imports: [
    TypeOrmModule.forFeature([Requisition, RequisitionLine, InventoryItem, User, WorkOrder]),
    AuthModule,
    RequestExpiryModule,
  ],
  controllers: [RequisitionsController],
  providers: [RequisitionsService],
  exports: [RequisitionsService],
})
export class RequisitionsModule {}
