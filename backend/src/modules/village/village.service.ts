import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { VillageRepository } from './village.repository';
import { QueryVillagesDto } from './dto/query-villages.dto';
import { MIN_SEARCH_WORD_LENGTH, toFulltextQuery } from './search/search-normalization';

@Injectable()
export class VillageService {
  constructor(private readonly villageRepository: VillageRepository) {}

  async findAll(query: QueryVillagesDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));

    if (query.governorateId !== undefined && query.governorateId !== '') {
      const governorateId = Number(query.governorateId);
      if (!Number.isInteger(governorateId) || governorateId < 1) {
        throw new BadRequestException('governorateId must be a positive integer');
      }
    }

    if (query.search?.trim() && toFulltextQuery(query.search) === null) {
      throw new BadRequestException(
        `search needs at least one word of ${MIN_SEARCH_WORD_LENGTH} or more letters`,
      );
    }

    const [villages, total] = await this.villageRepository.findPage(query, { page, limit });

    return {
      data: villages,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: number) {
    const village = await this.villageRepository.findById(id);
    if (!village) {
      throw new NotFoundException(`Village with ID ${id} was not found`);
    }

    const [governorate, names] = await Promise.all([
      this.villageRepository.findGovernorate(id),
      this.villageRepository.findNames(id),
    ]);

    return { ...village, governorate, names };
  }

  async findNames(id: number) {
    if (!(await this.villageRepository.exists(id))) {
      throw new NotFoundException(`Village with ID ${id} was not found`);
    }

    return this.villageRepository.findNames(id);
  }
}
