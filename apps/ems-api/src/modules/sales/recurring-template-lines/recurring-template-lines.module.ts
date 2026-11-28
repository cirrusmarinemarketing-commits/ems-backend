import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RecurringTemplateLine } from './entities/recurring-template-line.entity';
import { RecurringTemplateLineController } from './recurring-template-lines.controller';
import { RecurringTemplateLineService } from './recurring-template-lines.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([RecurringTemplateLine, User]), AuthModule],
  controllers: [RecurringTemplateLineController],
  providers: [RecurringTemplateLineService],
  exports: [RecurringTemplateLineService],
})
export class RecurringTemplateLineModule {}
