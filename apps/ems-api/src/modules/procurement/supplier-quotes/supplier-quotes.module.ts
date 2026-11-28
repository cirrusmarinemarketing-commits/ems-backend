import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SupplierQuote } from './entities/supplier-quote.entity';
import { SupplierQuoteController } from './supplier-quotes.controller';
import { SupplierQuoteService } from './supplier-quotes.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([SupplierQuote, User]), AuthModule],
  controllers: [SupplierQuoteController],
  providers: [SupplierQuoteService],
  exports: [SupplierQuoteService],
})
export class SupplierQuoteModule {}
