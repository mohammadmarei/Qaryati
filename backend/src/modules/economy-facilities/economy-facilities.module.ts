import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLogModule } from '../audit-log';
import { SourcesProvenanceModule } from '../sources-provenance';
import { AgriculturalProductsController } from './agriculture/agricultural-products.controller';
import { AgriculturalProductsRepository } from './agriculture/agricultural-products.repository';
import { AgriculturalProductsService } from './agriculture/agricultural-products.service';
import { VillageProductsController } from './agriculture/village-products.controller';
import { VillageProductsRepository } from './agriculture/village-products.repository';
import { VillageProductsService } from './agriculture/village-products.service';
import { EconomicActivitiesController } from './economic-activities/economic-activities.controller';
import { EconomicActivitiesRepository } from './economic-activities/economic-activities.repository';
import { EconomicActivitiesService } from './economic-activities/economic-activities.service';
import { AgriculturalProduct } from './entities/agricultural-product.entity';
import { EconomicActivity } from './entities/economic-activity.entity';
import { Facility } from './entities/facility.entity';
import { VillageAgriculturalProduct } from './entities/village-agricultural-product.entity';
import { FacilitiesController } from './facilities/facilities.controller';
import { FacilitiesRepository } from './facilities/facilities.repository';
import { FacilitiesService } from './facilities/facilities.service';
import { SourceReference } from './support/source-reference';
import { VillageLookup } from './support/village-lookup';

/**
 * Crops and agricultural products, local economic activities and public facilities of villages.
 *
 * Depends on `core`, `common`, `audit-log` and the public API of `sources-provenance`
 * (source checks, review queue, `@RequirePermission`). It never calls other content modules.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      EconomicActivity,
      Facility,
      AgriculturalProduct,
      VillageAgriculturalProduct,
    ]),
    SourcesProvenanceModule,
    AuditLogModule,
  ],
  controllers: [
    EconomicActivitiesController,
    FacilitiesController,
    AgriculturalProductsController,
    VillageProductsController,
  ],
  providers: [
    VillageLookup,
    SourceReference,
    EconomicActivitiesRepository,
    EconomicActivitiesService,
    FacilitiesRepository,
    FacilitiesService,
    AgriculturalProductsRepository,
    AgriculturalProductsService,
    VillageProductsRepository,
    VillageProductsService,
  ],
  exports: [EconomicActivitiesService, FacilitiesService, AgriculturalProductsService, VillageProductsService],
})
export class EconomyFacilitiesModule {}
