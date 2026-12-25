import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Sale } from './entities/sale.entity';
import { SaleLine } from './entities/sale-line.entity';
import { InventoryItem } from '../items/entities/inventory-item.entity';
import { SalesController } from './sales.controller';
import { SalesService } from './sales.service';
import { SalePaymentsService } from './sale-payments.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';
import { RequestExpiryModule } from '../request-expiry/request-expiry.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Sale, SaleLine, InventoryItem, User]),
    AuthModule,
    RequestExpiryModule,
  ],
  controllers: [SalesController],
  providers: [SalesService, SalePaymentsService],
  exports: [SalesService],
})
export class SalesModule {}
