import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JobActionMaster } from './entities/job-action.entity';
import { CreateJobActionDto } from './dto/create-job-action.dto';
import { UpdateJobActionDto } from './dto/update-job-action.dto';
import { JobClassificationQueryDto } from './dto/job-classification-query.dto';
import { rethrowDbError } from '../../common/db-error.util';

// Mirrors job-systems.service.ts exactly -- same deactivate-blocking
// reasoning (see that file's own comment), applied to operations.job_actions.
@Injectable()
export class JobActionsService {
  constructor(
    @InjectRepository(JobActionMaster)
    private readonly repository: Repository<JobActionMaster>,
  ) {}

  findAll(query?: JobClassificationQueryDto): Promise<JobActionMaster[]> {
    const where = query?.isActive === undefined ? {} : { isActive: query.isActive === 'true' };
    return this.repository.find({ where, order: { code: 'ASC' } });
  }

  async findOne(id: string): Promise<JobActionMaster> {
    const jobAction = await this.repository.findOne({ where: { id } });
    if (!jobAction) throw new NotFoundException(`Job Action ${id} not found`);
    return jobAction;
  }

  // See job-systems.service.ts's own findByCode() -- same reasoning.
  findByCode(code: number): Promise<JobActionMaster | null> {
    return this.repository.findOne({ where: { code } });
  }

  async create(dto: CreateJobActionDto): Promise<JobActionMaster> {
    const jobAction = this.repository.create(dto);
    try {
      return await this.repository.save(jobAction);
    } catch (error) {
      rethrowDbError(error);
    }
  }

  async update(id: string, dto: UpdateJobActionDto): Promise<JobActionMaster> {
    const jobAction = await this.findOne(id);
    Object.assign(jobAction, dto);
    try {
      return await this.repository.save(jobAction);
    } catch (error) {
      rethrowDbError(error);
    }
  }

  async setActive(id: string, isActive: boolean): Promise<JobActionMaster> {
    const jobAction = await this.findOne(id);
    jobAction.isActive = isActive;
    try {
      return await this.repository.save(jobAction);
    } catch (error) {
      rethrowDbError(error);
    }
  }

  async assertActiveForWorkOrder(id: string): Promise<JobActionMaster> {
    const jobAction = await this.findOne(id);
    if (!jobAction.isActive) {
      throw new BadRequestException(`Job Action ${id} is not active and cannot be assigned to a Work Order`);
    }
    return jobAction;
  }
}
