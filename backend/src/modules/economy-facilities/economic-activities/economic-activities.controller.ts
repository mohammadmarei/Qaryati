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
import type { Paginated } from '../../../common';
import { RequirePermission } from '../../sources-provenance';
import { CreateEconomicActivityDto } from './dto/create-economic-activity.dto';
import type { EconomicActivityResponse } from './dto/economic-activity.response';
import { ListEconomicActivitiesQueryDto } from './dto/list-economic-activities-query.dto';
import { UpdateEconomicActivityDto } from './dto/update-economic-activity.dto';
import { EconomicActivitiesService } from './economic-activities.service';

/**
 * Economic activities. A village owns its activities, so listing and creating are nested under
 * `/villages/:villageId`; an existing activity is addressed directly by id (one nesting level at most).
 * Reading is public; writing follows the permission policy: contributors/editors/admins create,
 * editors/admins update, admins delete.
 */
@Controller()
export class EconomicActivitiesController {
  constructor(private readonly activities: EconomicActivitiesService) {}

  @Get('villages/:villageId/economic-activities')
  list(
    @Param('villageId', ParseIntPipe) villageId: number,
    @Query() query: ListEconomicActivitiesQueryDto,
  ): Promise<Paginated<EconomicActivityResponse>> {
    return this.activities.listForVillage(villageId, query);
  }

  @Post('villages/:villageId/economic-activities')
  @RequirePermission('economic-activity', 'create')
  create(
    @Param('villageId', ParseIntPipe) villageId: number,
    @Body() dto: CreateEconomicActivityDto,
  ): Promise<EconomicActivityResponse> {
    return this.activities.create(villageId, dto);
  }

  @Get('economic-activities/:id')
  get(@Param('id', ParseIntPipe) id: number): Promise<EconomicActivityResponse> {
    return this.activities.get(id);
  }

  @Patch('economic-activities/:id')
  @RequirePermission('economic-activity', 'update')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateEconomicActivityDto,
  ): Promise<EconomicActivityResponse> {
    return this.activities.update(id, dto);
  }

  @Delete('economic-activities/:id')
  @RequirePermission('economic-activity', 'delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.activities.remove(id);
  }
}
