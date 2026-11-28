import { Module } from '@nestjs/common';
import { ClientAccessTokenModule } from './access-tokens/access-tokens.module';
import { ClientFeedbackModule } from './feedback/feedback.module';

@Module({
  imports: [ClientAccessTokenModule, ClientFeedbackModule],
})
export class PortalModule {}
