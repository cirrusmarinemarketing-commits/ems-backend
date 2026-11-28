import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Contact } from './entities/contact.entity';
import { ContactController } from './contacts.controller';
import { ContactService } from './contacts.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Contact, User]), AuthModule],
  controllers: [ContactController],
  providers: [ContactService],
  exports: [ContactService],
})
export class ContactModule {}
