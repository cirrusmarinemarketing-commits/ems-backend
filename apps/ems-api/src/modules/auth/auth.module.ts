
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';

import { User } from '../user-access/entities/user.entity';
import { UserAccount } from '../user-access/entities/user-account.entity';
import { UserProfile } from '../user-access/entities/user-profile.entity';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PermissionsService } from './permissions.service';

import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { PermissionGuard } from './guards/permission.guard';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      UserAccount,
      UserProfile,
    ]),

    ConfigModule,

    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>(
          'JWT_SECRET',
          'dev-insecure-secret-change-me',
        ),
        signOptions: {
          expiresIn: '24h',
        },
      }),
    }),
  ],

  controllers: [
    AuthController,
  ],

  providers: [
    AuthService,
    PermissionsService,
    JwtAuthGuard,
    PermissionGuard,
  ],

  exports: [
    JwtAuthGuard,
    PermissionGuard,
    PermissionsService,
    JwtModule,
  ],
})
export class AuthModule {}
