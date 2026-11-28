import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Vessel } from './entities/vessel.entity';
import { VesselsController } from './vessels.controller';
import { VesselProjectsController } from './vessel-projects.controller';
import { VesselsService } from './vessels.service';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';
import { ProjectsModule } from '../projects/projects.module';

// User imported alongside AuthModule so JwtAuthGuard's own dependencies
// resolve (the established lesson from this codebase's own uploads.module.ts
// DI fix, applied proactively here).
//
// claude_prompt.txt ("Backend phase 2 of the ship-repair project system"),
// Part 2, item 1: "extend the vessels module for item 1" --
// VesselProjectsController added here, not a separate module. ProjectsModule
// imported so it can reuse ProjectsService (unchanged methods plus the new
// findAllByVesselId) -- ProjectsModule itself only imports TaskModule/
// AuthModule, neither of which imports VesselsModule back, so this isn't
// circular.
@Module({
  imports: [TypeOrmModule.forFeature([Vessel, User]), AuthModule, ProjectsModule],
  controllers: [VesselsController, VesselProjectsController],
  providers: [VesselsService],
  exports: [VesselsService],
})
export class VesselsModule {}
