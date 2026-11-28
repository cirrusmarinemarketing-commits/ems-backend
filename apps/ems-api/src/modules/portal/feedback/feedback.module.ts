import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClientFeedback } from './entities/client-feedback.entity';
import { ClientFeedbackController } from './feedback.controller';
import { ClientFeedbackService } from './feedback.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([ClientFeedback, User]), AuthModule],
  controllers: [ClientFeedbackController],
  providers: [ClientFeedbackService],
  exports: [ClientFeedbackService],
})
export class ClientFeedbackModule {}
