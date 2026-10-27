import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Governorate } from '../../governorates/governorate.entity';

@Injectable()
export class GovernorateService {
  constructor(
    @InjectRepository(Governorate)
    private readonly governorateRepository: Repository<Governorate>,
  ) {}

  findAll() {
    return this.governorateRepository.find({
      order: { name: 'ASC' },
    });
  }
}