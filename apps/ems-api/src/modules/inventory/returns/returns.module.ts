import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Return } from './entities/return.entity';
import { ReturnLine } from './entities/return-line.entity';
import { ReturnLineLotAllocation } from './entities/return-line-lot-allocation.entity';
import { ReturnsController } from './returns.controller';
import { ReturnsService } from './returns.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';
import { RequestExpiryModule } from '../request-expiry/request-expiry.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Return, ReturnLine, ReturnLineLotAllocation, User]),
    AuthModule,
    RequestExpiryModule,
  ],
  controllers: [ReturnsController],
  providers: [ReturnsService],
  exports: [ReturnsService],
})
export class ReturnsModule {}
