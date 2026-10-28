import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
  BadRequestException,
} from '@nestjs/common';

import { VillageService } from './village.service';
import { QueryVillagesDto } from './dto/query-villages.dto';

@Controller('villages')
export class VillageController {
  constructor(private readonly villageService: VillageService) {}

  @Get()
  findAll(@Query() query: QueryVillagesDto) {
    if (
      query.governorateId &&
      (!Number.isInteger(Number(query.governorateId)) ||
        Number(query.governorateId) < 1)
    ) {
      throw new BadRequestException(
        'governorateId must be a positive integer',
      );
    }

    return this.villageService.findAll(query);
  }

  @Get(':id/names')
  findNames(@Param('id', ParseIntPipe) id: number) {
    return this.villageService.findNames(id);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.villageService.findOne(id);
  }
}