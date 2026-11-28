import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PayrollCalculationSnapshot } from './entities/payroll-calculation-snapshot.entity';
import { PayrollCalculationSnapshotController } from './payroll-calculation-snapshots.controller';
import { PayrollCalculationSnapshotService } from './payroll-calculation-snapshots.service';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

// AuthModule/User added so JwtAuthGuard/PermissionGuard can resolve their
// own User repository dependency in this module, same pattern as
// work-orders.module.ts.
@Module({
  imports: [TypeOrmModule.forFeature([PayrollCalculationSnapshot, User]), AuthModule],
  controllers: [PayrollCalculationSnapshotController],
  providers: [PayrollCalculationSnapshotService],
  exports: [PayrollCalculationSnapshotService],
})
export class PayrollCalculationSnapshotModule {}
