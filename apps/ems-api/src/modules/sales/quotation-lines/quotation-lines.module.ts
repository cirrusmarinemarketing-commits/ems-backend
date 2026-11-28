import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { QuotationLine } from './entities/quotation-line.entity';
import { QuotationLineController } from './quotation-lines.controller';
import { QuotationLineService } from './quotation-lines.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([QuotationLine, User]), AuthModule],
  controllers: [QuotationLineController],
  providers: [QuotationLineService],
  exports: [QuotationLineService],
})
export class QuotationLineModule {}
