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
import { CreateFacilityDto } from './dto/create-facility.dto';
import type { FacilityResponse } from './dto/facility.response';
import { ListFacilitiesQueryDto } from './dto/list-facilities-query.dto';
import { UpdateFacilityDto } from './dto/update-facility.dto';
import { FacilitiesService } from './facilities.service';

/**
 * Public facilities. A village owns its facilities, so listing and creating are nested under
 * `/villages/:villageId`; an existing facility is addressed directly by id (one nesting level at most).
 * Reading is public; writing follows the permission policy: contributors/editors/admins create,
 * editors/admins update, admins delete.
 */
@Controller()
export class FacilitiesController {
  constructor(private readonly facilities: FacilitiesService) {}

  @Get('villages/:villageId/facilities')
  list(
    @Param('villageId', ParseIntPipe) villageId: number,
    @Query() query: ListFacilitiesQueryDto,
  ): Promise<Paginated<FacilityResponse>> {
    return this.facilities.listForVillage(villageId, query);
  }

  @Post('villages/:villageId/facilities')
  @RequirePermission('facility', 'create')
  create(
    @Param('villageId', ParseIntPipe) villageId: number,
    @Body() dto: CreateFacilityDto,
  ): Promise<FacilityResponse> {
    return this.facilities.create(villageId, dto);
  }

  @Get('facilities/:id')
  get(@Param('id', ParseIntPipe) id: number): Promise<FacilityResponse> {
    return this.facilities.get(id);
  }

  @Patch('facilities/:id')
  @RequirePermission('facility', 'update')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateFacilityDto,
  ): Promise<FacilityResponse> {
    return this.facilities.update(id, dto);
  }

  @Delete('facilities/:id')
  @RequirePermission('facility', 'delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.facilities.remove(id);
  }
}
