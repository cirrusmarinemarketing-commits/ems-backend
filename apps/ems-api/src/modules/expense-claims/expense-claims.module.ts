import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ExpenseClaim } from './entities/expense-claim.entity';
import { ExpenseClaimController } from './expense-claims.controller';
import { ExpenseClaimService } from './expense-claims.service';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

// AuthModule/User added so JwtAuthGuard/PermissionGuard can resolve their
// own User repository dependency in this module, same pattern as
// work-orders.module.ts.
@Module({
  imports: [TypeOrmModule.forFeature([ExpenseClaim, User]), AuthModule],
  controllers: [ExpenseClaimController],
  providers: [ExpenseClaimService],
  exports: [ExpenseClaimService],
})
export class ExpenseClaimModule {}
