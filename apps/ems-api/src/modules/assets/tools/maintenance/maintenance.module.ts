import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ToolMaintenance } from './entities/tool-maintenance.entity';
import { ToolMaintenanceController } from './maintenance.controller';
import { ToolMaintenanceService } from './maintenance.service';
import { AuthModule } from '../../../auth/auth.module';
import { User } from '../../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([ToolMaintenance, User]), AuthModule],
  controllers: [ToolMaintenanceController],
  providers: [ToolMaintenanceService],
  exports: [ToolMaintenanceService],
})
export class ToolMaintenanceModule {}
