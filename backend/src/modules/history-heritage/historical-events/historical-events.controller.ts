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
import { CreateHistoricalEventDto } from './dto/create-historical-event.dto';
import type { HistoricalEventResponse } from './dto/historical-event.response';
import { ListHistoricalEventsQueryDto } from './dto/list-historical-events-query.dto';
import { UpdateHistoricalEventDto } from './dto/update-historical-event.dto';
import { HistoricalEventsService } from './historical-events.service';

/**
 * Historical events. A village owns its events, so listing and creating are nested under
 * `/villages/:villageId`; an existing event is addressed directly by id (one nesting level at most).
 * Reading is public; writing follows the permission policy: contributors/editors/admins create,
 * editors/admins update, admins delete.
 */
@Controller()
export class HistoricalEventsController {
  constructor(private readonly events: HistoricalEventsService) {}

  @Get('villages/:villageId/historical-events')
  list(
    @Param('villageId', ParseIntPipe) villageId: number,
    @Query() query: ListHistoricalEventsQueryDto,
  ): Promise<Paginated<HistoricalEventResponse>> {
    return this.events.listForVillage(villageId, query);
  }

  @Post('villages/:villageId/historical-events')
  @RequirePermission('historical-event', 'create')
  create(
    @Param('villageId', ParseIntPipe) villageId: number,
    @Body() dto: CreateHistoricalEventDto,
  ): Promise<HistoricalEventResponse> {
    return this.events.create(villageId, dto);
  }

  @Get('historical-events/:id')
  get(@Param('id', ParseIntPipe) id: number): Promise<HistoricalEventResponse> {
    return this.events.get(id);
  }

  @Patch('historical-events/:id')
  @RequirePermission('historical-event', 'update')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateHistoricalEventDto,
  ): Promise<HistoricalEventResponse> {
    return this.events.update(id, dto);
  }

  @Delete('historical-events/:id')
  @RequirePermission('historical-event', 'delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.events.remove(id);
  }
}
