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
import { PaginationQueryDto, type Paginated } from '../../common';
import { RequirePermission } from '../sources-provenance';
import { CreateVillageRelationDto } from './dto/create-village-relation.dto';
import { UpdateVillageRelationDto } from './dto/update-village-relation.dto';
import type { VillageRelationResponse } from './dto/village-relation.response';
import { VillageRelationsService } from './village-relations.service';

/**
 * Nearby villages. A village owns its links, so listing and creating are nested under `/villages/:villageId`;
 * an existing link is addressed directly by id (one nesting level at most). Reading is public; writing follows
 * the permission policy: contributors/editors/admins create, editors/admins update, admins delete.
 */
@Controller()
export class VillageRelationsController {
  constructor(private readonly relations: VillageRelationsService) {}

  @Get('villages/:villageId/relations')
  list(
    @Param('villageId', ParseIntPipe) villageId: number,
    @Query() query: PaginationQueryDto,
  ): Promise<Paginated<VillageRelationResponse>> {
    return this.relations.listForVillage(villageId, query);
  }

  @Post('villages/:villageId/relations')
  @RequirePermission('village-relation', 'create')
  create(
    @Param('villageId', ParseIntPipe) villageId: number,
    @Body() dto: CreateVillageRelationDto,
  ): Promise<VillageRelationResponse> {
    return this.relations.create(villageId, dto);
  }

  @Get('village-relations/:id')
  get(@Param('id', ParseIntPipe) id: number): Promise<VillageRelationResponse> {
    return this.relations.get(id);
  }

  @Patch('village-relations/:id')
  @RequirePermission('village-relation', 'update')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateVillageRelationDto,
  ): Promise<VillageRelationResponse> {
    return this.relations.update(id, dto);
  }

  @Delete('village-relations/:id')
  @RequirePermission('village-relation', 'delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.relations.remove(id);
  }
}
