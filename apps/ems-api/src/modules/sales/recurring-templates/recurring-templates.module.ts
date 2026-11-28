import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RecurringInvoiceTemplate } from './entities/recurring-invoice-template.entity';
import { RecurringTemplateController } from './recurring-templates.controller';
import { RecurringTemplateService } from './recurring-templates.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([RecurringInvoiceTemplate, User]), AuthModule],
  controllers: [RecurringTemplateController],
  providers: [RecurringTemplateService],
  exports: [RecurringTemplateService],
})
export class RecurringTemplateModule {}
