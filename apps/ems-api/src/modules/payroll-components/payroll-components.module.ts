import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PayrollComponent } from './entities/payroll-component.entity';
import { PayrollComponentController } from './payroll-components.controller';
import { PayrollComponentService } from './payroll-components.service';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

// AuthModule/User added so JwtAuthGuard/PermissionGuard can resolve their
// own User repository dependency in this module, same pattern as
// work-orders.module.ts.
@Module({
  imports: [TypeOrmModule.forFeature([PayrollComponent, User]), AuthModule],
  controllers: [PayrollComponentController],
  providers: [PayrollComponentService],
  exports: [PayrollComponentService],
})
export class PayrollComponentModule {}
