import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { SupplierLookupService } from './supplier-lookup.service';
import { SupplierLookupQueryDto } from './dto/supplier-lookup-query.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

// claude_prompt.txt ("Round 10: Lots and suppliers"), Task 3: "Protected
// only by the existing authentication; no permission checks." A
// genuinely new route -- JwtAuthGuard alone, no PermissionGuard.
@Controller('inventory/supplier-lookup')
export class SupplierLookupController {
  constructor(private readonly service: SupplierLookupService) {}

  @UseGuards(JwtAuthGuard)
  @Get()
  findAll(@Query() query: SupplierLookupQueryDto) {
    return this.service.findAll(query);
  }
}
