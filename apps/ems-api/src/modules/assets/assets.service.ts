import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Asset } from './entities/asset.entity';

@Injectable()
export class AssetService {
  constructor(
    @InjectRepository(Asset)
    private readonly assetRepository: Repository<Asset>,
  ) {}

  findAll(): Promise<Asset[]> {
    return this.assetRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<Asset | null> {
    return this.assetRepository.findOne({ where: { id } });
  }
}
