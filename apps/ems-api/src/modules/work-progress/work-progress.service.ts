import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Repository } from 'typeorm';
import { WorkProgressUpdate } from './entities/work-progress-update.entity';
import { CreateWorkProgressUpdateDto } from './dto/create-work-progress-update.dto';
import { rethrowDbError } from '../../common/db-error.util';
import { assertAtMostOneWorkTarget } from '../../common/work-target.util';

export interface FindWorkProgressQuery {
  teamMemberId?: string;
  projectId?: string;
  workOrderId?: string;
  scheduledJobId?: string;
  taskId?: string;
}

@Injectable()
export class WorkProgressService {
  constructor(
    @InjectRepository(WorkProgressUpdate)
    private readonly repository: Repository<WorkProgressUpdate>,
  ) {}

  findAll(query: FindWorkProgressQuery = {}): Promise<WorkProgressUpdate[]> {
    const where: FindOptionsWhere<WorkProgressUpdate> = {};
    if (query.teamMemberId) where.teamMemberId = query.teamMemberId;
    if (query.projectId) where.projectId = query.projectId;
    if (query.workOrderId) where.workOrderId = query.workOrderId;
    if (query.scheduledJobId) where.scheduledJobId = query.scheduledJobId;
    if (query.taskId) where.taskId = query.taskId;
    return this.repository.find({ where, order: { occurredAt: 'DESC' } });
  }

  findOne(id: string): Promise<WorkProgressUpdate | null> {
    return this.repository.findOne({ where: { id } });
  }

  async create(dto: CreateWorkProgressUpdateDto): Promise<WorkProgressUpdate> {
    assertAtMostOneWorkTarget(dto);
    const entity = this.repository.create({
      teamMemberId: dto.teamMemberId,
      projectId: dto.projectId ?? null,
      workOrderId: dto.workOrderId ?? null,
      scheduledJobId: dto.scheduledJobId ?? null,
      taskId: dto.taskId ?? null,
      progressPercent: dto.progressPercent ?? null,
      status: dto.status ?? null,
      notes: dto.notes ?? null,
      createdBy: dto.createdBy,
    });
    try {
      return await this.repository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
