import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ExchangeRateService } from './exchange-rate.service';
import { JwtAuthGuard } from '../modules/auth/guards/jwt-auth.guard';

@Controller('exchange-rate')
@UseGuards(JwtAuthGuard)
export class ExchangeRateController {
  constructor(private readonly exchangeRateService: ExchangeRateService) { }

  @Get()
  getRates(@Query('date') date?: string) {
    return this.exchangeRateService.getRates(date);
  }
}