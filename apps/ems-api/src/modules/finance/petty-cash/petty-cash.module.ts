import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PettyCashEntry } from './entities/petty-cash-entry.entity';
import { PettyCashEntryController } from './petty-cash.controller';
import { PettyCashEntryService } from './petty-cash.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([PettyCashEntry, User]), AuthModule],
  controllers: [PettyCashEntryController],
  providers: [PettyCashEntryService],
  exports: [PettyCashEntryService],
})
export class PettyCashEntryModule {}
