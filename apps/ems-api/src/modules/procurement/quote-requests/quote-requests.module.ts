import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { QuoteRequest } from './entities/quote-request.entity';
import { QuoteRequestController } from './quote-requests.controller';
import { QuoteRequestService } from './quote-requests.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([QuoteRequest, User]), AuthModule],
  controllers: [QuoteRequestController],
  providers: [QuoteRequestService],
  exports: [QuoteRequestService],
})
export class QuoteRequestModule {}
