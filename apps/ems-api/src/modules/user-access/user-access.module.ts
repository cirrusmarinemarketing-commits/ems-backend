import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './entities/user.entity';
import { UserAccessController } from './user-access.controller';
import { UserAccessService } from './user-access.service';
import { UserInviteModule } from './invites/invites.module';
import { AuthModule } from '../auth/auth.module';
import { StorageModule } from '../storage/storage.module';

// Imports AuthModule for JwtAuthGuard/PermissionGuard (to guard the new
// user CRUD routes) -- safe because AuthModule has no dependency back on
// UserAccessModule (see auth.module.ts's own comment). Exports
// UserAccessService so TeamMemberModule can create a login account inline
// during employee creation without duplicating user-creation logic.
// [Restore access_scope, make it editable, add profile photo upload]
// StorageModule added for UserAccessService's new uploadPhoto/removePhoto
// (decision 3) -- same shared StorageService TeamMemberModule now also
// imports, no circularity (see that module's own comment).
@Module({
  imports: [TypeOrmModule.forFeature([User]), UserInviteModule, AuthModule, StorageModule],
  controllers: [UserAccessController],
  providers: [UserAccessService],
  exports: [UserAccessService],
})
export class UserAccessModule {}
