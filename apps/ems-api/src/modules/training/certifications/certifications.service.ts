import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Certification } from './entities/certification.entity';
import { attachUserNames } from '../../../common/attach-user-name.util';

@Injectable()
export class CertificationService {
  constructor(
    @InjectRepository(Certification)
    private readonly certificationRepository: Repository<Certification>,
  ) {}

  private attachNames(rows: Certification[]): Promise<Certification[]> {
    return attachUserNames(
      this.certificationRepository.manager,
      rows,
      (r) => r.memberId,
      (r, name) => (r.memberName = name),
      (r, nickname) => (r.memberNickname = nickname),
    );
  }

  async findAll(): Promise<Certification[]> {
    const rows = await this.certificationRepository.find({ order: { createdAt: 'DESC' } });
    return this.attachNames(rows);
  }

  async findOne(id: string): Promise<Certification | null> {
    const row = await this.certificationRepository.findOne({ where: { id } });
    if (!row) return null;
    const [withName] = await this.attachNames([row]);
    return withName;
  }

  // [Complete EMS Backend Security Audit, claude_prompt.txt v225 --
  // Finding 4] Self-scoping for non-elevated (Staff/Technician) callers.
  async findAllForMember(memberId: string): Promise<Certification[]> {
    const rows = await this.certificationRepository.find({ where: { memberId }, order: { createdAt: 'DESC' } });
    return this.attachNames(rows);
  }
}
