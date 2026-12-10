import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Repository } from 'typeorm';
import { LeaveRequest } from './entities/leave-request.entity';
import { CreateLeaveRequestDto } from './dto/create-leave-request.dto';
import { ApproveLeaveRequestDto, RejectLeaveRequestDto } from './dto/review-leave-request.dto';
import { rethrowDbError } from '../../common/db-error.util';
import { attachUserNames } from '../../common/attach-user-name.util';

export interface FindLeaveRequestsQuery {
  employeeId?: string;
  status?: string;
}

@Injectable()
export class LeaveRequestService {
  constructor(
    @InjectRepository(LeaveRequest)
    private readonly leaveRequestRepository: Repository<LeaveRequest>,
  ) {}

  private attachNames(rows: LeaveRequest[]): Promise<LeaveRequest[]> {
    return attachUserNames(
      this.leaveRequestRepository.manager,
      rows,
      (r) => r.employeeId,
      (r, name) => (r.employeeName = name),
      (r, nickname) => (r.employeeNickname = nickname),
    );
  }

  async findAll(query: FindLeaveRequestsQuery = {}): Promise<LeaveRequest[]> {
    const where: FindOptionsWhere<LeaveRequest> = {};
    if (query.employeeId) where.employeeId = query.employeeId;
    if (query.status) where.status = query.status;
    const rows = await this.leaveRequestRepository.find({ where, order: { createdAt: 'DESC' } });
    return this.attachNames(rows);
  }

  async findOne(id: string): Promise<LeaveRequest | null> {
    const row = await this.leaveRequestRepository.findOne({ where: { id } });
    if (!row) return null;
    const [withName] = await this.attachNames([row]);
    return withName;
  }

  private async getOrThrow(id: string): Promise<LeaveRequest> {
    const record = await this.findOne(id);
    if (!record) throw new NotFoundException(`LeaveRequest ${id} not found`);
    return record;
  }

  async create(dto: CreateLeaveRequestDto): Promise<LeaveRequest> {
    const entity = this.leaveRequestRepository.create({
      employeeId: dto.employeeId,
      type: dto.type,
      startDate: dto.startDate,
      endDate: dto.endDate,
      days: dto.days.toString(),
      reason: dto.reason ?? null,
      status: 'pending',
      createdBy: dto.createdBy,
    });
    let saved: LeaveRequest;
    try {
      saved = await this.leaveRequestRepository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
    const [withName] = await this.attachNames([saved]);
    return withName;
  }

  // The only place payrollTreatment is ever written -- by a reviewer, never
  // the requesting employee. chk_leave_requests_payroll_treatment_requires_approval
  // is the DB-level backstop; this is the intended, friendly path to it.
  async approve(id: string, dto: ApproveLeaveRequestDto): Promise<LeaveRequest> {
    const current = await this.getOrThrow(id);
    if (current.status !== 'pending') {
      throw new ConflictException(`LeaveRequest ${id} is ${current.status}; only pending requests can be approved`);
    }
    try {
      await this.leaveRequestRepository.update(id, {
        status: 'approved',
        payrollTreatment: dto.payrollTreatment,
        reviewedBy: dto.reviewedBy,
        reviewNote: dto.reviewNote ?? null,
      });
    } catch (err) {
      rethrowDbError(err);
    }
    return this.getOrThrow(id);
  }

  async reject(id: string, dto: RejectLeaveRequestDto): Promise<LeaveRequest> {
    const current = await this.getOrThrow(id);
    if (current.status !== 'pending') {
      throw new ConflictException(`LeaveRequest ${id} is ${current.status}; only pending requests can be rejected`);
    }
    try {
      await this.leaveRequestRepository.update(id, {
        status: 'rejected',
        reviewedBy: dto.reviewedBy,
        reviewNote: dto.reviewNote ?? null,
      });
    } catch (err) {
      rethrowDbError(err);
    }
    return this.getOrThrow(id);
  }

  // Used by the payroll calculation engine -- every APPROVED leave request
  // whose date range overlaps the payroll period, regardless of which side
  // of the period boundary it starts/ends on (the engine clips to the
  // period itself).
  findApprovedOverlapping(employeeId: string, periodStart: string, periodEnd: string): Promise<LeaveRequest[]> {
    return this.leaveRequestRepository
      .createQueryBuilder('lr')
      .where('lr.employee_id = :employeeId', { employeeId })
      .andWhere('lr.status = :status', { status: 'approved' })
      .andWhere('lr.start_date <= :periodEnd AND lr.end_date >= :periodStart', { periodStart, periodEnd })
      .getMany();
  }
}
