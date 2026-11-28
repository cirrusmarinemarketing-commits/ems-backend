import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Asset } from './entities/asset.entity';
import { AssetController } from './assets.controller';
import { AssetService } from './assets.service';
import { ToolModule } from './tools/tools.module';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Asset, User]), ToolModule, AuthModule],
  controllers: [AssetController],
  providers: [AssetService],
  exports: [AssetService],
})
export class AssetModule {}
