import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ToolCheckout } from './entities/tool-checkout.entity';
import { ToolCheckoutController } from './checkouts.controller';
import { ToolCheckoutService } from './checkouts.service';
import { AuthModule } from '../../../auth/auth.module';
import { User } from '../../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([ToolCheckout, User]), AuthModule],
  controllers: [ToolCheckoutController],
  providers: [ToolCheckoutService],
  exports: [ToolCheckoutService],
})
export class ToolCheckoutModule {}
