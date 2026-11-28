import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PayrollRecord } from './entities/payroll-record.entity';
import { PayrollRecordController } from './payroll.controller';
import { PayrollRecordService } from './payroll.service';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

// AuthModule/User added so JwtAuthGuard/PermissionGuard can resolve their
// own User repository dependency in this module, same pattern as
// work-orders.module.ts.
@Module({
  imports: [TypeOrmModule.forFeature([PayrollRecord, User]), AuthModule],
  controllers: [PayrollRecordController],
  providers: [PayrollRecordService],
  exports: [PayrollRecordService],
})
export class PayrollRecordModule {}
