import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Project } from './entities/project.entity';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';
import { TaskModule } from './tasks/tasks.module';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Project, User]), TaskModule, AuthModule],
  controllers: [ProjectsController],
  providers: [ProjectsService],
  // [Selection lists -- item 5] Exported so WorkSessionModule can check a
  // Project target's status before allowing Check-in (symmetric with the
  // existing completed-Work-Order Check-in guard).
  exports: [ProjectsService],
})
export class ProjectsModule {}
