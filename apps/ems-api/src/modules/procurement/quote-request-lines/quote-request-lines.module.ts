import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { QuoteRequestLine } from './entities/quote-request-line.entity';
import { QuoteRequestLineController } from './quote-request-lines.controller';
import { QuoteRequestLineService } from './quote-request-lines.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([QuoteRequestLine, User]), AuthModule],
  controllers: [QuoteRequestLineController],
  providers: [QuoteRequestLineService],
  exports: [QuoteRequestLineService],
})
export class QuoteRequestLineModule {}
