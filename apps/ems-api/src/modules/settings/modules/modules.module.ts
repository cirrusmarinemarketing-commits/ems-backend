import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SystemModule } from './entities/system-module.entity';
import { SystemModuleController } from './modules.controller';
import { SystemModuleService } from './modules.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([SystemModule, User]), AuthModule],
  controllers: [SystemModuleController],
  providers: [SystemModuleService],
  exports: [SystemModuleService],
})
export class SystemModuleModule {}
