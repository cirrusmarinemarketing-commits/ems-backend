import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DocTemplate } from './entities/doc-template.entity';
import { DocTemplateController } from './templates.controller';
import { DocTemplateService } from './templates.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([DocTemplate, User]), AuthModule],
  controllers: [DocTemplateController],
  providers: [DocTemplateService],
  exports: [DocTemplateService],
})
export class DocTemplateModule {}
