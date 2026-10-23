import { Module } from '@nestjs/common';
import { AppConfigService } from '../../core/config/app-config.service';
import { OpenMeteoGeoProvider } from './adapters/open-meteo.geo-provider';
import { GeoController } from './geo.controller';
import { GEO_PROVIDER } from './geo-provider.port';
import { GeoService } from './geo.service';

/**
 * The only module that calls the external map service (architecture rule 7, ADR-0007).
 *
 * Public API for other modules (import from `./index`):
 * - `GeoService.searchPlaces / elevation / elevations`.
 *
 * To change provider, write another adapter that implements `GeoProvider`
 * and bind it to `GEO_PROVIDER` here; nothing else changes.
 */
@Module({
  controllers: [GeoController],
  providers: [
    {
      provide: GEO_PROVIDER,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => new OpenMeteoGeoProvider(config.geo),
    },
    GeoService,
  ],
  exports: [GeoService],
})
export class GeoProviderModule {}
