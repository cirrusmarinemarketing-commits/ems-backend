import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { VesselsService } from './vessels.service';
import { CreateVesselDto } from './dto/create-vessel.dto';
import { UpdateVesselDto } from './dto/update-vessel.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../user-access/entities/user.entity';

const UUID_PARAM = ':id';

// claude_prompt.txt ("Phase 1 of a new ship-repair project system"), Task 2:
// "mirror [the projects controller's] exact approach... do not add new
// permission codes or permission migrations. If mirroring requires them,
// stop and tell me instead." It does -- no vessels.* permission codes
// exist in core.permissions (checked live), and the projects controller
// gates every route with PermissionGuard + a resource-scoped code. Stopped
// and asked; you chose authentication only (JwtAuthGuard, no
// PermissionGuard) for every route below, matching the precedent already
// used elsewhere in this codebase for a brand-new module with no existing
// permission concept (e.g. supplier-lookup, stock-adjustments).
@Controller('vessels')
export class VesselsController {
  constructor(private readonly vesselsService: VesselsService) {}

  @UseGuards(JwtAuthGuard)
  @Get()
  findAll() {
    return this.vesselsService.findAll();
  }

  @UseGuards(JwtAuthGuard)
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string) {
    const vessel = await this.vesselsService.findOne(id);
    if (!vessel) throw new NotFoundException(`Vessel ${id} not found`);
    return vessel;
  }

  // claude_prompt.txt ("Backend phase 2 of the ship-repair project
  // system"), Part 2: createdBy is now always the authenticated caller,
  // never the request body.
  @UseGuards(JwtAuthGuard)
  @Post()
  create(@Body() dto: CreateVesselDto, @CurrentUser() user: User) {
    return this.vesselsService.create(dto, user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(UUID_PARAM)
  async update(@Param('id') id: string, @Body() dto: UpdateVesselDto) {
    const existing = await this.vesselsService.findOne(id);
    if (!existing) throw new NotFoundException(`Vessel ${id} not found`);
    return this.vesselsService.update(id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(UUID_PARAM)
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    const existing = await this.vesselsService.findOne(id);
    if (!existing) throw new NotFoundException(`Vessel ${id} not found`);
    await this.vesselsService.remove(id);
  }
}
