import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Not, Repository } from 'typeorm';
import { Project } from './entities/project.entity';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { rethrowDbError } from '../../common/db-error.util';

@Injectable()
export class ProjectsService {
  constructor(
    @InjectRepository(Project)
    private readonly projectsRepository: Repository<Project>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  // [Selection lists -- item 5] `excludeCompleted` is opt-in (default
  // false), so the plain `GET /projects` every existing caller already
  // uses (the Projects list/management page, other pickers) keeps seeing
  // every Project unchanged -- only callers that explicitly want "only
  // records that are NOT completed" (e.g. the Technician Report form's
  // Project select) pass it.
  //
  // [Phase 1 quotations parity] `clientName` added -- purely additive, no
  // existing field renamed/removed/retyped. The reference app's own
  // projects picker (`quotations/backend`, GET /quotations/projects)
  // needs `{id,name,clientId,clientName}`; since this route is otherwise
  // already a superset of that shape with the same field names
  // (`id`/`name`/`clientId` all match), adding the one missing field here
  // was the smaller change versus a dedicated picker route. Looked up in
  // one extra query (not N+1) and merged onto the entity results by
  // clientId, so the main `find()` path and its ordering/filtering are
  // completely unchanged.
  async findAll(excludeCompleted = false): Promise<(Project & { clientName: string | null })[]> {
    const projects = await this.projectsRepository.find({
      where: excludeCompleted ? { status: Not('completed') } : {},
      order: { createdAt: 'DESC' },
    });

    const clientIds = [...new Set(projects.map((p) => p.clientId).filter((id): id is string => id != null))];
    const clientNameById = new Map<string, string>();
    if (clientIds.length) {
      const rows: { id: string; name: string }[] = await this.dataSource.query(
        `SELECT id, name FROM crm.clients WHERE id = ANY($1::uuid[])`,
        [clientIds],
      );
      for (const row of rows) clientNameById.set(row.id, row.name);
    }

    return projects.map((p) => ({ ...p, clientName: p.clientId ? (clientNameById.get(p.clientId) ?? null) : null }));
  }

  findOne(id: string): Promise<Project | null> {
    return this.projectsRepository.findOne({ where: { id } });
  }

  // claude_prompt.txt ("Backend phase 2 of the ship-repair project
  // system"), Part 2, item 1: "GET (list the vessel's projects)." New,
  // additive method -- findAll() above is intentionally untouched. Same
  // clientName enrichment as findAll(), for consistency with its sibling.
  async findAllByVesselId(vesselId: string): Promise<(Project & { clientName: string | null })[]> {
    const projects = await this.projectsRepository.find({
      where: { vesselId },
      order: { createdAt: 'DESC' },
    });

    const clientIds = [...new Set(projects.map((p) => p.clientId).filter((id): id is string => id != null))];
    const clientNameById = new Map<string, string>();
    if (clientIds.length) {
      const rows: { id: string; name: string }[] = await this.dataSource.query(
        `SELECT id, name FROM crm.clients WHERE id = ANY($1::uuid[])`,
        [clientIds],
      );
      for (const row of rows) clientNameById.set(row.id, row.name);
    }

    return projects.map((p) => ({ ...p, clientName: p.clientId ? (clientNameById.get(p.clientId) ?? null) : null }));
  }

  async create(dto: CreateProjectDto): Promise<Project> {
    try {
      const entity = this.projectsRepository.create({
        ...dto,
        budget: dto.budget?.toString(),
      });
      return await this.projectsRepository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async update(id: string, dto: UpdateProjectDto): Promise<Project | null> {
    try {
      await this.projectsRepository.update(
        { id },
        {
          ...dto,
          budget: dto.budget?.toString(),
        },
      );
    } catch (err) {
      rethrowDbError(err);
    }
    return this.findOne(id);
  }

  // operations.work_orders.project_id, operations.scheduled_jobs.project_id,
  // sales.invoices.project_id, etc. are all ON DELETE SET NULL -- deleting a
  // project never orphans those rows, it just clears the reference.
  // projects.tasks.project_id is ON DELETE CASCADE -- its tasks go with it.
  async remove(id: string): Promise<void> {
    try {
      await this.projectsRepository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
