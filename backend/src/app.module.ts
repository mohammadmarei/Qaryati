import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { HealthModule } from './health/health.module';

import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

// Entities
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

@Module({
  imports: [
    // Existing health module
    HealthModule,

    // Load environment variables from .env
    ConfigModule.forRoot({
      isGlobal: true,
    }),

    // Connect TypeORM to MySQL
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'mysql' as const,
        host: configService.get<string>('DB_HOST'),
        port: configService.get<number>('DB_PORT', 3306),
        username: configService.get<string>('DB_USERNAME'),
        password: configService.get<string>('DB_PASSWORD'),
        database: configService.get<string>('DB_DATABASE'),
        entities,
        synchronize: false,
      }),
    }),
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}