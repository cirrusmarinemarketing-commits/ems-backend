import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JobSystemMaster } from './entities/job-system.entity';
import { CreateJobSystemDto } from './dto/create-job-system.dto';
import { UpdateJobSystemDto } from './dto/update-job-system.dto';
import { JobClassificationQueryDto } from './dto/job-classification-query.dto';
import { rethrowDbError } from '../../common/db-error.util';

// claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD & Work
// Order Integration"), Section 2. Shaped on work-types.service.ts /
// inventory/units' UnitService -- the same lookup-table CRUD shape this
// codebase already uses for every other Master Data table.
//
// [Deactivate-blocking reasoning, stated explicitly per CLAUDE.md's "state
// exactly what will change" rule] Section 2 says "prevent deletion or
// deactivation when it would violate existing Work Order references," but
// Section 6 separately requires "inactive Master records remain available
// for historical Work Order display." Deactivating a row never actually
// violates a Work Order's reference to it -- the row still exists, the FK
// is still valid, and operations.work_orders.job_system_id has no CHECK
// that its target be active. Only a hard DELETE can violate that FK (the
// migration's own `ON DELETE RESTRICT`), and DELETE is not one of this
// section's required operations at all. So deactivate() here is a plain,
// unconditional toggle -- blocking it would directly contradict Section 6,
// not satisfy Section 2's "violate" clause, which has no real target to
// violate in the deactivate case.
@Injectable()
export class JobSystemsService {
  constructor(
    @InjectRepository(JobSystemMaster)
    private readonly repository: Repository<JobSystemMaster>,
  ) {}

  findAll(query?: JobClassificationQueryDto): Promise<JobSystemMaster[]> {
    const where = query?.isActive === undefined ? {} : { isActive: query.isActive === 'true' };
    return this.repository.find({ where, order: { code: 'ASC' } });
  }

  async findOne(id: string): Promise<JobSystemMaster> {
    const jobSystem = await this.repository.findOne({ where: { id } });
    if (!jobSystem) throw new NotFoundException(`Job System ${id} not found`);
    return jobSystem;
  }

  // claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD & Work
  // Order Integration"), Section 5: used only by WorkOrderService's
  // legacy-classification translation bridge (resolving a caller-supplied
  // legacy `jobSystem` enum value to the equivalent Master Table row) --
  // never called from this module's own controller. Returns null rather
  // than throwing, since "no Master row exists yet for this code" is a
  // valid, non-error outcome for that bridge (it just leaves jobSystemId
  // unresolved rather than failing the whole request).
  //
  // claude_prompt.txt ("Backend Fix -- Work Order Legacy Column Mapping &
  // Vessel Abbreviation DTO"), Issue 1: the other bridge this method used
  // to also serve (a legacy `workTypeId`'s own code) is removed --
  // operations.work_types, which that bridge read, is dropped entirely by
  // the already-executed 1796208000000-RetireLegacyWorkOrderClassification.
  findByCode(code: number): Promise<JobSystemMaster | null> {
    return this.repository.findOne({ where: { code } });
  }

  async create(dto: CreateJobSystemDto): Promise<JobSystemMaster> {
    const jobSystem = this.repository.create(dto);
    try {
      return await this.repository.save(jobSystem);
    } catch (error) {
      rethrowDbError(error);
    }
  }

  async update(id: string, dto: UpdateJobSystemDto): Promise<JobSystemMaster> {
    const jobSystem = await this.findOne(id);
    Object.assign(jobSystem, dto);
    try {
      return await this.repository.save(jobSystem);
    } catch (error) {
      rethrowDbError(error);
    }
  }

  async setActive(id: string, isActive: boolean): Promise<JobSystemMaster> {
    const jobSystem = await this.findOne(id);
    jobSystem.isActive = isActive;
    try {
      return await this.repository.save(jobSystem);
    } catch (error) {
      rethrowDbError(error);
    }
  }

  // Used by WorkOrderService (Section 4) to validate a caller-supplied
  // jobSystemId both exists and is active before a Work Order is created
  // or its classification changed. Throws, rather than returning a
  // boolean, so every caller gets the same clean 400/404 without
  // duplicating the check.
  async assertActiveForWorkOrder(id: string): Promise<JobSystemMaster> {
    const jobSystem = await this.findOne(id);
    if (!jobSystem.isActive) {
      throw new BadRequestException(`Job System ${id} is not active and cannot be assigned to a Work Order`);
    }
    return jobSystem;
  }
}
