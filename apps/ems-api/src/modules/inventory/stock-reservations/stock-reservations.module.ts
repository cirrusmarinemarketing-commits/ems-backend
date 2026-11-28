import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StockReservation } from './entities/stock-reservation.entity';
import { StockReservationsController } from './stock-reservations.controller';
import { StockReservationsService } from './stock-reservations.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';
import { RequestExpiryModule } from '../request-expiry/request-expiry.module';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: InventoryItem removed -- the read-only service no
// longer validates against it directly (part_id's own FK already
// enforces this at the database level). job-parts.module.ts still imports
// this module for StockReservationsService's old create/release/consume
// methods, which no longer exist -- a known break, see inventory_new.md.
@Module({
  imports: [TypeOrmModule.forFeature([StockReservation, User]), AuthModule, RequestExpiryModule],
  controllers: [StockReservationsController],
  providers: [StockReservationsService],
  exports: [StockReservationsService],
})
export class StockReservationsModule {}
