import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SupplierQuoteLine } from './entities/supplier-quote-line.entity';
import { SupplierQuoteLineController } from './supplier-quote-lines.controller';
import { SupplierQuoteLineService } from './supplier-quote-lines.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([SupplierQuoteLine, User]), AuthModule],
  controllers: [SupplierQuoteLineController],
  providers: [SupplierQuoteLineService],
  exports: [SupplierQuoteLineService],
})
export class SupplierQuoteLineModule {}
