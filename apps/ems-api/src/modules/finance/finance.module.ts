import { Module } from '@nestjs/common';
import { AccountModule } from './accounts/accounts.module';
import { JournalEntryModule } from './journal-entries/journal-entries.module';
import { BudgetModule } from './budgets/budgets.module';
import { PettyCashEntryModule } from './petty-cash/petty-cash.module';

@Module({
  imports: [AccountModule, JournalEntryModule, BudgetModule, PettyCashEntryModule],
})
export class FinanceModule {}
