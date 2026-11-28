import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StockBalancesController } from './stock-balances.controller';
import { StockBalancesService } from './stock-balances.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';
import { RequestExpiryModule } from '../request-expiry/request-expiry.module';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: StockBalance entity removed -- its table is gone;
// the service now queries the Round 1 views directly via DataSource, no
// TypeOrmModule.forFeature entry needed for them.
@Module({
  imports: [TypeOrmModule.forFeature([User]), AuthModule, RequestExpiryModule],
  controllers: [StockBalancesController],
  providers: [StockBalancesService],
  exports: [StockBalancesService],
})
export class StockBalancesModule {}
