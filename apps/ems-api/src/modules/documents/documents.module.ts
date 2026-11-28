import { Module } from '@nestjs/common';
import { ContractModule } from './contracts/contracts.module';
import { SharedDocumentModule } from './shared-documents/shared-documents.module';
import { DocTemplateModule } from './templates/templates.module';

@Module({
  imports: [ContractModule, SharedDocumentModule, DocTemplateModule],
})
export class DocumentsModule {}
