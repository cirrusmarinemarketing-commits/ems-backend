import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InventoryItem } from './entities/inventory-item.entity';
import { InventoryItemController } from './items.controller';
import { InventoryItemService } from './items.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

// [Phase 1 — Authorization Hardening] AuthModule for JwtAuthGuard/
// PermissionGuard; TypeOrmModule.forFeature([User]) alongside it -- same
// pattern as every other guarded module in this task (see job-parts.module.ts
// for the fuller explanation). JobPartModule already imports this module
// (for the catalog-snapshot lookup in JobPartService.create()), so AuthModule
// ends up imported transitively there too -- no circularity, since
// AuthModule imports nothing back.
//
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 3: StockBalance/ItemUnit/ItemLot/ItemEquivalentGroup
// removed -- they only existed here for getStockOverview(), which is
// removed too (see items.service.ts).
@Module({
  imports: [
    TypeOrmModule.forFeature([InventoryItem, User]),
    AuthModule,
  ],
  controllers: [InventoryItemController],
  providers: [InventoryItemService],
  exports: [InventoryItemService],
})
export class InventoryItemModule {}
