import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Quotation } from './entities/quotation.entity';
import { QuotationExternalGroup } from './entities/quotation-external-group.entity';
import { QuotationExternalPart } from './entities/quotation-external-part.entity';
import { QuotationController } from './quotations.controller';
import { QuotationService } from './quotations.service';
import { QuotationExpiryTask } from './quotation-expiry.task';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Quotation, QuotationExternalGroup, QuotationExternalPart, User]),
    AuthModule,
  ],
  controllers: [QuotationController],
  providers: [QuotationService, QuotationExpiryTask],
  exports: [QuotationService],
})
export class QuotationModule {}
