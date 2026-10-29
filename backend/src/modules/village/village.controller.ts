import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  BadRequestException,
} from '@nestjs/common';

import { RequirePermission } from '../sources-provenance';
import { VillageService } from './village.service';
import { QueryVillagesDto } from './dto/query-villages.dto';
import { CreateVillageDto } from './dto/create-village.dto';
import { UpdateVillageDto } from './dto/update-village.dto';

/**
 * Villages. Reading is public; writing follows the permission policy (ADR-0004):
 * contributors/editors/admins create, editors/admins update and publish, admins delete.
 */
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

  @Post()
  @RequirePermission('village', 'create')
  create(@Body() dto: CreateVillageDto) {
    return this.villageService.create(dto);
  }

  @Patch(':id')
  @RequirePermission('village', 'update')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateVillageDto) {
    return this.villageService.update(id, dto);
  }

  @Delete(':id')
  @RequirePermission('village', 'delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.villageService.remove(id);
  }
}