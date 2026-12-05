import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';
import { InventoryItem } from '../items/entities/inventory-item.entity';
import { ReturnLine } from '../returns/entities/return-line.entity';
import { StockLedger } from '../stock-ledger/entities/stock-ledger.entity';
import { DamagedItem } from './entities/damaged-item.entity';
import { DamagedItemStatusHistory } from './entities/damaged-item-status-history.entity';
import { DamagedItemsController } from './damaged-items.controller';
import { DamagedItemsService } from './damaged-items.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([DamagedItem, DamagedItemStatusHistory, InventoryItem, ReturnLine, StockLedger, User]),
    AuthModule,
  ],
  controllers: [DamagedItemsController],
  providers: [DamagedItemsService],
  exports: [DamagedItemsService],
})
export class DamagedItemsModule {}
