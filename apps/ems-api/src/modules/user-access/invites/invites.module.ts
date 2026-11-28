import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserInvite } from './entities/user-invite.entity';
import { UserInviteController } from './invites.controller';
import { UserInviteService } from './invites.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([UserInvite, User]), AuthModule],
  controllers: [UserInviteController],
  providers: [UserInviteService],
  exports: [UserInviteService],
})
export class UserInviteModule {}
