import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { WorkOrderService } from '../work-orders/work-orders.service';
import { ProjectsService } from '../projects/projects.service';
import { CreateProjectWorkOrderDto } from './dto/create-project-work-order.dto';
import { UpdateProjectWorkOrderDto } from './dto/update-project-work-order.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../user-access/entities/user.entity';

const UUID_PARAM = ':id';

// claude_prompt.txt ("Backend phase 2 of the ship-repair project system"),
// Part 2, item 2: "/projects/:projectId/work-orders... Put each in its own
// module." JwtAuthGuard only, no PermissionGuard. createdBy always the
// authenticated caller; projectId always the path param; number/type are
// never accepted (see WorkOrderService.createForProject()).
@Controller('projects/:projectId/work-orders')
export class ProjectWorkOrdersController {
  constructor(
    private readonly workOrderService: WorkOrderService,
    private readonly projectsService: ProjectsService,
  ) {}

  private async requireProject(projectId: string): Promise<void> {
    const project = await this.projectsService.findOne(projectId);
    if (!project) throw new NotFoundException(`Project ${projectId} not found`);
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  async findAll(@Param('projectId') projectId: string) {
    await this.requireProject(projectId);
    return this.workOrderService.findByProjectId(projectId);
  }

  // claude_prompt.txt ("Backend phase 2 of the ship-repair project
  // system"), Part 2, item 2: "Technicians: reuse WorkOrderService.
  // syncTechnicians. Assign exactly the ids in technicianIds; do NOT
  // auto-add the caller." Unlike WorkOrderController.create() (which
  // merges in assignedTo and the caller themselves), this only ever
  // assigns what the caller explicitly sent -- undefined means "none
  // sent," so nothing is reconciled at all, same as update() below.
  //
  // claude_prompt.txt ("Atomic technician assignment on the new work-order
  // routes"): the work-order write and the technician sync are now one
  // transaction inside createForProject() itself -- this handler no
  // longer calls syncTechnicians() separately, so a bad technician id can
  // no longer leave a work-order row behind with no technicians synced.
  @UseGuards(JwtAuthGuard)
  @Post()
  async create(@Param('projectId') projectId: string, @Body() dto: CreateProjectWorkOrderDto, @CurrentUser() user: User) {
    await this.requireProject(projectId);
    const { technicianIds, ...rest } = dto;
    return this.workOrderService.createForProject({ ...rest, projectId, createdBy: user.id }, technicianIds, user.id);
  }

  // "Return 404 unless the work order exists AND belongs to that
  // project" -- a project that doesn't exist can never have a work order
  // pointing at it (operations.work_orders.project_id is ON DELETE
  // RESTRICT, so a referenced project can never be deleted out from
  // under its work orders either), so this one check already covers both
  // cases without a separate project lookup.
  private async requireOwnWorkOrder(projectId: string, id: string) {
    const workOrder = await this.workOrderService.findOne(id);
    if (!workOrder || workOrder.projectId !== projectId) {
      throw new NotFoundException(`Work order ${id} not found for project ${projectId}`);
    }
    return workOrder;
  }

  @UseGuards(JwtAuthGuard)
  @Get(UUID_PARAM)
  async findOne(@Param('projectId') projectId: string, @Param('id') id: string) {
    return this.requireOwnWorkOrder(projectId, id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(UUID_PARAM)
  async update(
    @Param('projectId') projectId: string,
    @Param('id') id: string,
    @Body() dto: UpdateProjectWorkOrderDto,
    @CurrentUser() user: User,
  ) {
    await this.requireOwnWorkOrder(projectId, id);
    const { technicianIds, ...rest } = dto;
    return this.workOrderService.updateForProject(id, rest, technicianIds, user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(UUID_PARAM)
  @HttpCode(204)
  async remove(@Param('projectId') projectId: string, @Param('id') id: string) {
    await this.requireOwnWorkOrder(projectId, id);
    await this.workOrderService.remove(id);
  }
}
