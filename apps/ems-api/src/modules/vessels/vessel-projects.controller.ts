import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { VesselsService } from './vessels.service';
import { ProjectsService } from '../projects/projects.service';
import { CreateVesselProjectDto } from './dto/create-vessel-project.dto';
import { UpdateVesselProjectDto } from './dto/update-vessel-project.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../user-access/entities/user.entity';

const UUID_PARAM = ':id';

// claude_prompt.txt ("Backend phase 2 of the ship-repair project system"),
// Part 2, item 1: "/vessels/:vesselId/projects... Put each in its own
// module (extend the vessels module for item 1...)." JwtAuthGuard only, no
// PermissionGuard -- same as the rest of VesselsModule. createdBy always
// the authenticated caller; vesselId always the path param, never the body.
@Controller('vessels/:vesselId/projects')
export class VesselProjectsController {
  constructor(
    private readonly vesselsService: VesselsService,
    private readonly projectsService: ProjectsService,
  ) {}

  private async requireVessel(vesselId: string): Promise<void> {
    const vessel = await this.vesselsService.findOne(vesselId);
    if (!vessel) throw new NotFoundException(`Vessel ${vesselId} not found`);
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  async findAll(@Param('vesselId') vesselId: string) {
    await this.requireVessel(vesselId);
    return this.projectsService.findAllByVesselId(vesselId);
  }

  @UseGuards(JwtAuthGuard)
  @Post()
  async create(@Param('vesselId') vesselId: string, @Body() dto: CreateVesselProjectDto, @CurrentUser() user: User) {
    await this.requireVessel(vesselId);
    return this.projectsService.create({ ...dto, vesselId, createdBy: user.id });
  }

  // "Return 404 unless the project exists AND belongs to that vessel" --
  // a vessel that doesn't exist can never have a project pointing at it
  // (projects.vessel_id is ON DELETE RESTRICT, so a referenced vessel can
  // never be deleted out from under its projects either), so this one
  // check already covers both cases without a separate vessel lookup.
  private async requireOwnProject(vesselId: string, id: string) {
    const project = await this.projectsService.findOne(id);
    if (!project || project.vesselId !== vesselId) {
      throw new NotFoundException(`Project ${id} not found for vessel ${vesselId}`);
    }
    return project;
  }

  @UseGuards(JwtAuthGuard)
  @Get(UUID_PARAM)
  async findOne(@Param('vesselId') vesselId: string, @Param('id') id: string) {
    return this.requireOwnProject(vesselId, id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(UUID_PARAM)
  async update(@Param('vesselId') vesselId: string, @Param('id') id: string, @Body() dto: UpdateVesselProjectDto) {
    await this.requireOwnProject(vesselId, id);
    return this.projectsService.update(id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(UUID_PARAM)
  @HttpCode(204)
  async remove(@Param('vesselId') vesselId: string, @Param('id') id: string) {
    await this.requireOwnProject(vesselId, id);
    await this.projectsService.remove(id);
  }
}
