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
} from '@nestjs/common';
import type { Paginated } from '../../common';
import { RequirePermission } from '../sources-provenance';
import { CreatePopulationRecordDto } from './dto/create-population-record.dto';
import { ListPopulationRecordsQueryDto } from './dto/list-population-records-query.dto';
import type { PopulationRecordResponse } from './dto/population-record.response';
import { UpdatePopulationRecordDto } from './dto/update-population-record.dto';
import { PopulationService } from './population.service';

/**
 * Population history. A village owns its records, so listing and creating are nested under
 * `/villages/:villageId`; an existing record is addressed directly by id (one nesting level at most).
 * Reading is public; writing follows the permission policy: contributors/editors/admins create,
 * editors/admins update, admins delete.
 */
@Controller()
export class PopulationController {
  constructor(private readonly population: PopulationService) {}

  @Get('villages/:villageId/population-records')
  list(
    @Param('villageId', ParseIntPipe) villageId: number,
    @Query() query: ListPopulationRecordsQueryDto,
  ): Promise<Paginated<PopulationRecordResponse>> {
    return this.population.listForVillage(villageId, query);
  }

  @Post('villages/:villageId/population-records')
  @RequirePermission('population-record', 'create')
  create(
    @Param('villageId', ParseIntPipe) villageId: number,
    @Body() dto: CreatePopulationRecordDto,
  ): Promise<PopulationRecordResponse> {
    return this.population.create(villageId, dto);
  }

  @Get('population-records/:id')
  get(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<PopulationRecordResponse> {
    return this.population.get(id);
  }

  @Patch('population-records/:id')
  @RequirePermission('population-record', 'update')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePopulationRecordDto,
  ): Promise<PopulationRecordResponse> {
    return this.population.update(id, dto);
  }

  @Delete('population-records/:id')
  @RequirePermission('population-record', 'delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.population.remove(id);
  }
}
