import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppConfigService } from './core/config/app-config.service';
import { CoreModule } from './core/core.module';
import { buildTypeOrmOptions } from './core/database/typeorm-options';
import { AuditLogModule } from './modules/audit-log';
import { AuthModule } from './modules/auth';
import { EconomyFacilitiesModule } from './modules/economy-facilities';
import { GeoProviderModule } from './modules/geo-provider';
import { SourcesProvenanceModule } from './modules/sources-provenance';
import { UsersModule } from './modules/users';
import { VillageApiModule } from './modules/village/village.module';
import { GovernorateModule } from './modules/governorate/governorate.module';

// Entities not yet owned by a feature module. Each owner moves theirs into
// src/modules/<name>/entities and registers them with TypeOrmModule.forFeature().
import { VillageRelation } from './village-relations/village-relation.entity';
import { Governorate } from './governorates/governorate.entity';
import { HistoricalEvent } from './historical-events/historical-event.entity';
import { Landmark } from './landmarks/landmark.entity';
import { PopulationRecord } from './population-records/population-record.entity';
import { VillageName } from './village-names/village-name.entity';

const entities = [
  VillageRelation,
  Governorate,
  HistoricalEvent,
  Landmark,
  PopulationRecord,
  VillageName,
];

/**
 * Composition root: wires the platform (core) and the database together.
 * Feature modules are added to `imports` as they are created.
 */
@Module({
  imports: [
    CoreModule,
    TypeOrmModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => buildTypeOrmOptions(config.database, entities),
    }),
    // Auth first: its global guards (rate limit, then token) run before any other guard.
    AuthModule,
    UsersModule,
    SourcesProvenanceModule,
    AuditLogModule,
    GeoProviderModule,
    VillageApiModule,
    GovernorateModule,
    EconomyFacilitiesModule,
  ],
})
export class AppModule {}
