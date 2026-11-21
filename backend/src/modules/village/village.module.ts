import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Village } from './entities/village.entity';
import { VillageName } from '../../village-names/village-name.entity';
import { Governorate } from '../../governorates/governorate.entity';
import { VillageController } from './village.controller';
import { VillageRepository } from './village.repository';
import { VillageService } from './village.service';
import { VillageSearchIndex } from './search/village-search-index';
import { VillageNamesController } from './names/village-names.controller';
import { VillageNamesRepository } from './names/village-names.repository';
import { VillageNamesService } from './names/village-names.service';
import { AuditLogModule } from '../audit-log';
import { SourcesProvenanceModule } from '../sources-provenance';

@Module({
  imports: [TypeOrmModule.forFeature([Village, VillageName, Governorate]), SourcesProvenanceModule, AuditLogModule],
  controllers: [VillageController, VillageNamesController],
  providers: [VillageRepository, VillageService, VillageSearchIndex, VillageNamesRepository, VillageNamesService],
  exports: [VillageService, VillageRepository, VillageSearchIndex],
})
export class VillageApiModule {}
