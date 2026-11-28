import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SharedDocument } from './entities/shared-document.entity';
import { SharedDocumentController } from './shared-documents.controller';
import { SharedDocumentService } from './shared-documents.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([SharedDocument, User]), AuthModule],
  controllers: [SharedDocumentController],
  providers: [SharedDocumentService],
  exports: [SharedDocumentService],
})
export class SharedDocumentModule {}
