import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClientAccessToken } from './entities/client-access-token.entity';
import { ClientAccessTokenController } from './access-tokens.controller';
import { ClientAccessTokenService } from './access-tokens.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([ClientAccessToken, User]), AuthModule],
  controllers: [ClientAccessTokenController],
  providers: [ClientAccessTokenService],
  exports: [ClientAccessTokenService],
})
export class ClientAccessTokenModule {}
