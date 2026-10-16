import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppConfigService } from './core/config/app-config.service';
import { CoreModule } from './core/core.module';
import { buildTypeOrmOptions } from './core/database/typeorm-options';

// Entities not yet owned by a feature module. Each owner moves theirs into
// src/modules/<name>/entities and registers them with TypeOrmModule.forFeature().
import { Village } from './villages/village.entity';
import { Source } from './sources/source.entity';
import { VillageRelation } from './village-relations/village-relation.entity';
import { AgriculturalProduct } from './agricultural-products/agricultural-product.entity';
import { AuditLog } from './audit-logs/audit-log.entity';
import { EconomicActivity } from './economic-activities/economic-activity.entity';
import { Facility } from './facilities/facility.entity';
import { Governorate } from './governorates/governorate.entity';
import { HistoricalEvent } from './historical-events/historical-event.entity';
import { Landmark } from './landmarks/landmark.entity';
import { PopulationRecord } from './population-records/population-record.entity';
import { Role } from './roles/role.entity';
import { User } from './users/user.entity';
import { UserRole } from './user-roles/user-role.entity';
import { Verification } from './verification/verification.entity';
import { VillageName } from './village-names/village-name.entity';
import { VillageAgriculturalProduct } from './village-agricultural-products/village-agricultural-product.entity';

const entities = [
  Village,
  Source,
  VillageRelation,
  AgriculturalProduct,
  AuditLog,
  EconomicActivity,
  Facility,
  Governorate,
  HistoricalEvent,
  Landmark,
  PopulationRecord,
  Role,
  User,
  UserRole,
  Verification,
  VillageName,
  VillageAgriculturalProduct,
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
  ],
})
export class AppModule {}
