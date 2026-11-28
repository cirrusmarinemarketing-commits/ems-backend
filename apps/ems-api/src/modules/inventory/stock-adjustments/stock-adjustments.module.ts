import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StockAdjustment } from './entities/stock-adjustment.entity';
import { StockAdjustmentLine } from './entities/stock-adjustment-line.entity';
import { InventoryItem } from '../items/entities/inventory-item.entity';
import { Lot } from '../item-lots/entities/lot.entity';
import { StockAdjustmentsController } from './stock-adjustments.controller';
import { StockAdjustmentsService } from './stock-adjustments.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';
import { RequestExpiryModule } from '../request-expiry/request-expiry.module';

// claude_prompt.txt ("Round 11: Stock adjustments"), Task 2: shaped
// directly on requisitions.module.ts. User is imported alongside
// AuthModule so JwtAuthGuard's own dependencies resolve -- the Round 7
// uploads.module.ts lesson (see inventory_new.md), applied proactively.
@Module({
  imports: [
    TypeOrmModule.forFeature([StockAdjustment, StockAdjustmentLine, InventoryItem, Lot, User]),
    AuthModule,
    RequestExpiryModule,
  ],
  controllers: [StockAdjustmentsController],
  providers: [StockAdjustmentsService],
  exports: [StockAdjustmentsService],
})
export class StockAdjustmentsModule {}
