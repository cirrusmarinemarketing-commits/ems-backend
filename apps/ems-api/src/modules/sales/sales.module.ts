import { Module } from '@nestjs/common';
import { RecurringTemplateModule } from './recurring-templates/recurring-templates.module';
import { RecurringTemplateLineModule } from './recurring-template-lines/recurring-template-lines.module';
import { InvoiceModule } from './invoices/invoices.module';
import { InvoiceLineModule } from './invoice-lines/invoice-lines.module';
import { PaymentModule } from './payments/payments.module';
import { QuotationModule } from './quotations/quotations.module';
import { QuotationLineModule } from './quotation-lines/quotation-lines.module';
import { ReportsModule } from './reports/reports.module';

@Module({
  imports: [
    RecurringTemplateModule,
    RecurringTemplateLineModule,
    InvoiceModule,
    InvoiceLineModule,
    PaymentModule,
    QuotationModule,
    QuotationLineModule,
    ReportsModule,
  ],
})
export class SalesModule {}
