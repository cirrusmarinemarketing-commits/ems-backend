import { Controller, Get, NotFoundException, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { CompaniesService } from './companies.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

// [Companies -> core migration, claude_prompt.txt] "add read-only
// endpoints GET /companies (list) and GET /companies/:id (with bank
// accounts), authenticated like the other endpoints. No create/update/
// delete endpoints and no company management UI." Company data is
// cross-cutting reference data read by several unrelated permission
// domains (HR department/account creation, inventory items, sales
// quotations) -- there is no existing permission key that represents
// "read company reference data" in this app's catalog, and inventing one
// is explicitly out of scope ("do not invent... permission keys"). Per
// the task's own literal wording ("authenticated", not "authorized for
// permission X"), these two routes require only a valid session
// (JwtAuthGuard), the same as every other guarded route in this app
// requires at minimum, with no additional @RequirePermission check.
@Controller('companies')
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  // GET /companies
  // GET /companies?activeOnly=true
  @UseGuards(JwtAuthGuard)
  @Get()
  findAll(@Query('activeOnly') activeOnly?: string) {
    return this.companiesService.findAll(activeOnly === 'true');
  }

  // GET /companies/:id
  @UseGuards(JwtAuthGuard)
  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const company = await this.companiesService.findOne(id);
    if (!company) {
      throw new NotFoundException('Company not found');
    }
    return company;
  }
}
