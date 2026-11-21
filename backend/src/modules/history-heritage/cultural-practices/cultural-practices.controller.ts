import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import type { Paginated } from '../../../common';
import { RequirePermission } from '../../sources-provenance';
import { CreateCulturalPracticeDto } from './dto/create-cultural-practice.dto';
import type { CulturalPracticeResponse } from './dto/cultural-practice.response';
import { ListCulturalPracticesQueryDto } from './dto/list-cultural-practices-query.dto';
import { UpdateCulturalPracticeDto } from './dto/update-cultural-practice.dto';
import { CulturalPracticesService } from './cultural-practices.service';

/**
 * Cultural characteristics. A village owns them, so listing and creating are nested under
 * `/villages/:villageId`; an existing one is addressed by its own id. Reading is public; writing follows the
 * permission policy (`cultural-practice`): contributors/editors/admins create, editors/admins update,
 * admins delete.
 */
@Controller()
export class CulturalPracticesController {
  constructor(private readonly practices: CulturalPracticesService) {}

  @Get('villages/:villageId/cultural-practices')
  list(@Param('villageId', ParseIntPipe) villageId: number, @Query() query: ListCulturalPracticesQueryDto): Promise<Paginated<CulturalPracticeResponse>> {
    return this.practices.listForVillage(villageId, query);
  }

  @Post('villages/:villageId/cultural-practices')
  @RequirePermission('cultural-practice', 'create')
  create(@Param('villageId', ParseIntPipe) villageId: number, @Body() dto: CreateCulturalPracticeDto): Promise<CulturalPracticeResponse> {
    return this.practices.create(villageId, dto);
  }

  @Get('cultural-practices/:id')
  get(@Param('id', ParseIntPipe) id: number): Promise<CulturalPracticeResponse> {
    return this.practices.get(id);
  }

  @Patch('cultural-practices/:id')
  @RequirePermission('cultural-practice', 'update')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCulturalPracticeDto): Promise<CulturalPracticeResponse> {
    return this.practices.update(id, dto);
  }

  @Delete('cultural-practices/:id')
  @RequirePermission('cultural-practice', 'delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.practices.remove(id);
  }
}
