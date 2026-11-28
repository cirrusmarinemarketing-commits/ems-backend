import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Tool } from './entities/tool.entity';
import { ToolController } from './tools.controller';
import { ToolService } from './tools.service';
import { ToolCheckoutModule } from './checkouts/checkouts.module';
import { ToolMaintenanceModule } from './maintenance/maintenance.module';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Tool, User]), ToolCheckoutModule, ToolMaintenanceModule, AuthModule],
  controllers: [ToolController],
  providers: [ToolService],
  exports: [ToolService],
})
export class ToolModule {}
