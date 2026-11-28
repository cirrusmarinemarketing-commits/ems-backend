import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PurchaseOrderLine } from './entities/purchase-order-line.entity';
import { PurchaseOrderLineController } from './purchase-order-lines.controller';
import { PurchaseOrderLineService } from './purchase-order-lines.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([PurchaseOrderLine, User]), AuthModule],
  controllers: [PurchaseOrderLineController],
  providers: [PurchaseOrderLineService],
  exports: [PurchaseOrderLineService],
})
export class PurchaseOrderLineModule {}
