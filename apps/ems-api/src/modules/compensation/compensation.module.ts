import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Compensation } from './entities/compensation.entity';
import { CompensationController } from './compensation.controller';
import { CompensationService } from './compensation.service';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

// AuthModule/User added so JwtAuthGuard/PermissionGuard can resolve their
// own User repository dependency in this module, same pattern as
// work-orders.module.ts.
@Module({
  imports: [TypeOrmModule.forFeature([Compensation, User]), AuthModule],
  controllers: [CompensationController],
  providers: [CompensationService],
  exports: [CompensationService],
})
export class CompensationModule {}
