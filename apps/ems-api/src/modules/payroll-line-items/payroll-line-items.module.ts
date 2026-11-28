import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PayrollLineItem } from './entities/payroll-line-item.entity';
import { PayrollRecord } from '../payroll/entities/payroll-record.entity';
import { PayrollLineItemController } from './payroll-line-items.controller';
import { PayrollLineItemService } from './payroll-line-items.service';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

@Module({
  // PayrollRecord is registered here too (not imported via PayrollModule) so
  // this module can check the parent record's status without depending on
  // the whole payroll module -- avoids a payroll <-> payroll-line-items
  // <-> payroll-periods import cycle. AuthModule/User added so
  // JwtAuthGuard/PermissionGuard can resolve their own User repository
  // dependency in this module, same pattern as work-orders.module.ts.
  imports: [TypeOrmModule.forFeature([PayrollLineItem, PayrollRecord, User]), AuthModule],
  controllers: [PayrollLineItemController],
  providers: [PayrollLineItemService],
  exports: [PayrollLineItemService],
})
export class PayrollLineItemModule {}
