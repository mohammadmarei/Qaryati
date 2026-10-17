import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import type { Paginated } from '../../../common';
import { RequirePermission } from '../permissions/require-permission.decorator';
import { CreateSourceDto } from './dto/create-source.dto';
import { ListSourcesQueryDto } from './dto/list-sources-query.dto';
import type { SourceResponse, SourceUsageResponse } from './dto/source.response';
import { UpdateSourceDto } from './dto/update-source.dto';
import { SourcesService } from './sources.service';

/**
 * `/api/v1/sources` — reading is public; writing follows the permission policy:
 * contributors/editors/admins create, editors/admins update, admins delete.
 */
@Controller('sources')
export class SourcesController {
  constructor(private readonly sources: SourcesService) {}

  @Get()
  list(@Query() query: ListSourcesQueryDto): Promise<Paginated<SourceResponse>> {
    return this.sources.list(query);
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number): Promise<SourceResponse> {
    return this.sources.get(id);
  }

  /** How many records cite this source, per kind of data. */
  @Get(':id/usage')
  usage(@Param('id', ParseIntPipe) id: number): Promise<SourceUsageResponse> {
    return this.sources.usage(id);
  }

  @Post()
  @RequirePermission('source', 'create')
  create(@Body() dto: CreateSourceDto): Promise<SourceResponse> {
    return this.sources.create(dto);
  }

  @Patch(':id')
  @RequirePermission('source', 'update')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateSourceDto): Promise<SourceResponse> {
    return this.sources.update(id, dto);
  }

  @Delete(':id')
  @RequirePermission('source', 'delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.sources.remove(id);
  }
}
