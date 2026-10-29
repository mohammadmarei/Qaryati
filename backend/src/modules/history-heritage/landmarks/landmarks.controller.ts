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
import { CreateLandmarkDto } from './dto/create-landmark.dto';
import type { LandmarkResponse } from './dto/landmark.response';
import { ListLandmarksQueryDto } from './dto/list-landmarks-query.dto';
import { UpdateLandmarkDto } from './dto/update-landmark.dto';
import { LandmarksService } from './landmarks.service';

/**
 * Landmarks and heritage sites. A village owns its landmarks, so listing and creating are nested under
 * `/villages/:villageId`; an existing landmark is addressed directly by id (one nesting level at most).
 * Reading is public; writing follows the permission policy: contributors/editors/admins create,
 * editors/admins update, admins delete.
 */
@Controller()
export class LandmarksController {
  constructor(private readonly landmarks: LandmarksService) {}

  @Get('villages/:villageId/landmarks')
  list(
    @Param('villageId', ParseIntPipe) villageId: number,
    @Query() query: ListLandmarksQueryDto,
  ): Promise<Paginated<LandmarkResponse>> {
    return this.landmarks.listForVillage(villageId, query);
  }

  @Post('villages/:villageId/landmarks')
  @RequirePermission('landmark', 'create')
  create(
    @Param('villageId', ParseIntPipe) villageId: number,
    @Body() dto: CreateLandmarkDto,
  ): Promise<LandmarkResponse> {
    return this.landmarks.create(villageId, dto);
  }

  @Get('landmarks/:id')
  get(@Param('id', ParseIntPipe) id: number): Promise<LandmarkResponse> {
    return this.landmarks.get(id);
  }

  @Patch('landmarks/:id')
  @RequirePermission('landmark', 'update')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateLandmarkDto,
  ): Promise<LandmarkResponse> {
    return this.landmarks.update(id, dto);
  }

  @Delete('landmarks/:id')
  @RequirePermission('landmark', 'delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.landmarks.remove(id);
  }
}
