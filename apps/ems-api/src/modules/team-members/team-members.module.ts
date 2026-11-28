import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TeamMember } from './entities/team-member.entity';
import { TeamMemberController } from './team-members.controller';
import { TeamMemberService } from './team-members.service';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';
import { StorageModule } from '../storage/storage.module';

// [Adapt ems-backend to the new core.users schema] UserAccessModule is no
// longer imported here -- TeamMemberService.create used to optionally
// create a brand-new login account inline via UserAccessService
// ("newUserAccount"); that concept is gone (decision 4), so this module no
// longer depends on UserAccessModule at all. AuthModule/User still needed
// so JwtAuthGuard/PermissionGuard can resolve their own User repository
// dependency in this module, same pattern as work-orders.module.ts.
// [Restore access_scope, make it editable, add profile photo upload]
// StorageModule added for TeamMemberService's new uploadPhoto/removePhoto
// (decision 3) -- no circularity: StorageModule only imports the User
// *entity* class and AuthModule, never UserAccessModule or this module.
@Module({
  imports: [TypeOrmModule.forFeature([TeamMember, User]), AuthModule, StorageModule],
  controllers: [TeamMemberController],
  providers: [TeamMemberService],
  exports: [TeamMemberService],
})
export class TeamMemberModule {}
