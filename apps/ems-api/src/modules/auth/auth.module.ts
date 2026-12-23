
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';

import { User } from '../user-access/entities/user.entity';
import { UserAccount } from '../user-access/entities/user-account.entity';
import { UserProfile } from '../user-access/entities/user-profile.entity';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PermissionsService } from './permissions.service';

import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { LoginThrottlerGuard } from './guards/login-throttler.guard';
import { PermissionGuard } from './guards/permission.guard';

@Module({
  imports: [
    ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 10 }] }),

    TypeOrmModule.forFeature([
      User,
      UserAccount,
      UserProfile,
    ]),

    ConfigModule,

    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const secret = config.get<string>('JWT_SECRET');
        if (!secret || secret.length < 32) {
          throw new Error('JWT_SECRET must be set to a random value of at least 32 characters');
        }
        return {
          secret,
          signOptions: {
            expiresIn: '24h',
          },
        };
      },
    }),
  ],

  controllers: [
    AuthController,
  ],

  providers: [
    AuthService,
    PermissionsService,
    JwtAuthGuard,
    LoginThrottlerGuard,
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
