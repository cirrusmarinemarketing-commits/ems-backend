import { Module } from '@nestjs/common';
import { RequestExpiryService } from './request-expiry.service';

// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 4: a small shared module so every consumer
// (requisitions, returns, sales, stock-reservations, stock-balances,
// dashboard) imports the same single RequestExpiryService instance, not
// separate copies of the same query.
@Module({
  providers: [RequestExpiryService],
  exports: [RequestExpiryService],
})
export class RequestExpiryModule {}
