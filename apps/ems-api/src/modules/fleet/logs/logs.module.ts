import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { VehicleLog } from './entities/vehicle-log.entity';
import { VehicleLogController } from './logs.controller';
import { VehicleLogService } from './logs.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([VehicleLog, User]), AuthModule],
  controllers: [VehicleLogController],
  providers: [VehicleLogService],
  exports: [VehicleLogService],
})
export class VehicleLogModule {}
