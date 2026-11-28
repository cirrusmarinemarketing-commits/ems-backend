import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InvoiceLine } from './entities/invoice-line.entity';
import { InvoiceLineController } from './invoice-lines.controller';
import { InvoiceLineService } from './invoice-lines.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([InvoiceLine, User]), AuthModule],
  controllers: [InvoiceLineController],
  providers: [InvoiceLineService],
  exports: [InvoiceLineService],
})
export class InvoiceLineModule {}
