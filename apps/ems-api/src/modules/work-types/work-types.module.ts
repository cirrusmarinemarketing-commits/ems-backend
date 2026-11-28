import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WorkType } from './entities/work-type.entity';
import { WorkTypesController } from './work-types.controller';
import { WorkTypesService } from './work-types.service';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([WorkType, User]), AuthModule],
  controllers: [WorkTypesController],
  providers: [WorkTypesService],
  exports: [WorkTypesService],
})
export class WorkTypesModule {}
