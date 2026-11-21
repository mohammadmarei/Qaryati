import { Module } from '@nestjs/common';
import { EconomyFacilitiesModule } from '../economy-facilities';
import { GeographyModule } from '../geography';
import { HistoryHeritageModule } from '../history-heritage';
import { PopulationModule } from '../population';
import { SourcesProvenanceModule } from '../sources-provenance';
import { VillageApiModule } from '../village/village.module';
import { VillageProfileController } from './village-profile.controller';
import { VillageProfileService } from './village-profile.service';

/**
 * Read-only composition of a full village page from the content modules (architecture document,
 * section 3). It only calls their public services and owns no table.
 */
@Module({
  imports: [VillageApiModule, PopulationModule, HistoryHeritageModule, EconomyFacilitiesModule, SourcesProvenanceModule, GeographyModule],
  controllers: [VillageProfileController],
  providers: [VillageProfileService],
})
export class VillageProfileModule {}
