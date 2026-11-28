import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WorkflowRule } from './entities/workflow-rule.entity';
import { WorkflowRuleController } from './workflow-rules.controller';
import { WorkflowRuleService } from './workflow-rules.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([WorkflowRule, User]), AuthModule],
  controllers: [WorkflowRuleController],
  providers: [WorkflowRuleService],
  exports: [WorkflowRuleService],
})
export class WorkflowRuleModule {}
