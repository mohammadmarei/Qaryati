import { Controller, Get, Query } from '@nestjs/common';
import { RequirePermission } from '../sources-provenance/permissions';
import { ElevationQueryDto, SearchPlacesQueryDto } from './dto/geo-queries.dto';
import { GeoService, type ElevationResult, type GeoStatus, type PlaceSearchResult } from './geo.service';

/**
 * `/api/v1/geo` — lookups in the external map service, for the people who
 * enter village data (suggest coordinates for a name, fill in the elevation).
 * Signed-in users only, so anonymous traffic cannot use up the provider.
 */
@Controller('geo')
export class GeoController {
  constructor(private readonly geo: GeoService) {}

  @Get('places')
  @RequirePermission('geo', 'read')
  places(@Query() query: SearchPlacesQueryDto): Promise<PlaceSearchResult> {
    return this.geo.searchPlaces(query.q, {
      language: query.lang,
      limit: query.limit,
      countryCode: query.country,
      withinPalestine: query.withinPalestine,
    });
  }

  @Get('elevation')
  @RequirePermission('geo', 'read')
  elevation(@Query() query: ElevationQueryDto): Promise<ElevationResult> {
    return this.geo.elevation({ latitude: query.lat, longitude: query.lng });
  }

  @Get('status')
  @RequirePermission('geo', 'read')
  status(): GeoStatus {
    return this.geo.status();
  }
}
