import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProjectWorkOrdersController } from './project-work-orders.controller';
import { WorkOrderModule } from '../work-orders/work-orders.module';
import { ProjectsModule } from '../projects/projects.module';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';
import { RequisitionsModule } from '../inventory/requisitions/requisitions.module';

// claude_prompt.txt ("Backend phase 2 of the ship-repair project system"),
// Part 2, item 2: a new module (not an extension of WorkOrderModule --
// the task says "new modules for items 2 and 3"). Imports WorkOrderModule
// to reuse WorkOrderService (createForProject/updateForProject/
// findByProjectId/syncTechnicians, all new/existing methods, none
// changed) and ProjectsModule for the 404-on-missing-project check.
// Neither WorkOrderModule nor ProjectsModule imports this module back, so
// this stays one-directional.
@Module({
  imports: [TypeOrmModule.forFeature([User]), WorkOrderModule, ProjectsModule, RequisitionsModule, AuthModule],
  controllers: [ProjectWorkOrdersController],
})
export class ProjectWorkOrdersModule {}
