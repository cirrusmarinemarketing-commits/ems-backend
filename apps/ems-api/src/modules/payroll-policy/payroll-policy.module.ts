import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PayrollPolicySetting } from './entities/payroll-policy-setting.entity';
import { PayrollPolicyController } from './payroll-policy.controller';
import { PayrollPolicyService } from './payroll-policy.service';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

// AuthModule/User added so JwtAuthGuard/PermissionGuard can resolve their
// own User repository dependency in this module, same pattern as
// work-orders.module.ts.
@Module({
  imports: [TypeOrmModule.forFeature([PayrollPolicySetting, User]), AuthModule],
  controllers: [PayrollPolicyController],
  providers: [PayrollPolicyService],
  exports: [PayrollPolicyService],
})
export class PayrollPolicyModule {}
