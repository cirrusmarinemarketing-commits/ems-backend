import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserInvite } from './entities/user-invite.entity';

@Injectable()
export class UserInviteService {
  constructor(
    @InjectRepository(UserInvite)
    private readonly userInviteRepository: Repository<UserInvite>,
  ) {}

  findAll(): Promise<UserInvite[]> {
    return this.userInviteRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<UserInvite | null> {
    return this.userInviteRepository.findOne({ where: { id } });
  }
}
