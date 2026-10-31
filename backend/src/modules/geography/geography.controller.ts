import { Body, Controller, Get, Param, ParseIntPipe, Patch } from '@nestjs/common';
import { RequirePermission } from '../sources-provenance';
import type { GeographyResponse, GeographySuggestionsResponse } from './dto/geography.response';
import { UpdateGeographyDto } from './dto/update-geography.dto';
import { GeographyService } from './geography.service';

/**
 * Geographic facts of a village. Reading is public; editing follows the village permissions
 * (editors and admins update); suggestions call the external provider, so they need a signed-in role (ADR-0007).
 */
@Controller('villages/:villageId/geography')
export class GeographyController {
  constructor(private readonly geography: GeographyService) {}

  @Get()
  get(@Param('villageId', ParseIntPipe) villageId: number): Promise<GeographyResponse> {
    return this.geography.get(villageId);
  }

  @Patch()
  @RequirePermission('village', 'update')
  update(
    @Param('villageId', ParseIntPipe) villageId: number,
    @Body() dto: UpdateGeographyDto,
  ): Promise<GeographyResponse> {
    return this.geography.update(villageId, dto);
  }

  @Get('suggestions')
  @RequirePermission('geo', 'read')
  suggestions(@Param('villageId', ParseIntPipe) villageId: number): Promise<GeographySuggestionsResponse> {
    return this.geography.suggestions(villageId);
  }
}
