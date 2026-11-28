import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InventoryItem } from '../items/entities/inventory-item.entity';
import { Lot } from './entities/lot.entity';
import { LotLine } from './entities/lot-line.entity';
import { ItemLotsController } from './item-lots.controller';
import { ItemLotsService } from './item-lots.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: ItemLot/ItemSupplier (purchase-receipts entities,
// that module removed) and Supplier (procurement -- no longer used here;
// supplier is free text on the Round 1 Lot entity) replaced by the new
// Lot/LotLine entities over the Round 1 schema.
@Module({
  imports: [
    TypeOrmModule.forFeature([InventoryItem, Lot, LotLine, User]),
    AuthModule,
  ],
  controllers: [ItemLotsController],
  providers: [ItemLotsService],
  exports: [ItemLotsService],
})
export class ItemLotsModule {}
