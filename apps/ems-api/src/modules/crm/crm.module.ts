import { Module } from '@nestjs/common';
import { ClientModule } from './clients/clients.module';
import { ContactModule } from './contacts/contacts.module';
import { InteractionModule } from './interactions/interactions.module';

@Module({
  imports: [ClientModule, ContactModule, InteractionModule],
})
export class CrmModule {}
