import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Village } from '../../villages/village.entity';
import { VillageRelation } from '../../village-relations/village-relation.entity';
import { AuditLogModule } from '../audit-log';
import { GeoProviderModule } from '../geo-provider';
import { SourcesProvenanceModule } from '../sources-provenance';
import { VillageApiModule } from '../village/village.module';
import { GeographyController } from './geography.controller';
import { GeographyRepository } from './geography.repository';
import { GeographyService } from './geography.service';
import { VillageRelationsController } from './village-relations.controller';
import { VillageRelationsService } from './village-relations.service';

/**
 * Geography of villages: nearby villages with distances, and the geographic facts of a village
 * (coordinates, elevation, land area) with their plausibility checks and external suggestions.
 *
 * Depends on `core`, `common`, the public API of `sources-provenance` (source checks, review queue,
 * `@RequirePermission`), `audit-log`, `geo-provider` and the village module (it writes the village's own
 * columns through `VillageService`, so those rules live in one place).
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([VillageRelation, Village]),
    SourcesProvenanceModule,
    AuditLogModule,
    GeoProviderModule,
    VillageApiModule,
  ],
  controllers: [VillageRelationsController, GeographyController],
  providers: [GeographyRepository, VillageRelationsService, GeographyService],
  exports: [VillageRelationsService, GeographyService],
})
export class GeographyModule {}
