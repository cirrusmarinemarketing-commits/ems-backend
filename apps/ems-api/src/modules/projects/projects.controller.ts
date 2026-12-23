import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ProjectsService } from './projects.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { ParseUuidLikePipe } from '../../common/parse-uuid-like.pipe';

const UUID_PARAM = ':id';

@Controller('projects')
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('projects.read')
  @Get()
  findAll(@Query('excludeCompleted') excludeCompleted?: string) {
    return this.projectsService.findAll(excludeCompleted === 'true');
  }

  // Constrained to an actual UUID shape so it can never swallow the sibling
  // static route GET /projects/tasks as id="tasks".
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('projects.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id', ParseUuidLikePipe) id: string) {
    const project = await this.projectsService.findOne(id);
    if (!project) throw new NotFoundException(`Project ${id} not found`);
    return project;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('projects.create')
  @Post()
  create(@Body() dto: CreateProjectDto) {
    return this.projectsService.create(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('projects.update')
  @Patch(UUID_PARAM)
  async update(@Param('id', ParseUuidLikePipe) id: string, @Body() dto: UpdateProjectDto) {
    const existing = await this.projectsService.findOne(id);
    if (!existing) throw new NotFoundException(`Project ${id} not found`);
    return this.projectsService.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('projects.delete')
  @Delete(UUID_PARAM)
  @HttpCode(204)
  async remove(@Param('id', ParseUuidLikePipe) id: string) {
    const existing = await this.projectsService.findOne(id);
    if (!existing) throw new NotFoundException(`Project ${id} not found`);
    await this.projectsService.remove(id);
  }
}
