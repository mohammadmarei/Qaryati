import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SourcesProvenanceModule } from '../sources-provenance';
import { PopulationRecord } from './entities/population-record.entity';
import { PopulationController } from './population.controller';
import { PopulationRepository } from './population.repository';
import { PopulationService } from './population.service';

/**
 * Population history of villages: records with a value, a reference year and a source.
 *
 * Depends on `core`, `common` and the public API of `sources-provenance`
 * (source checks, review queue, `@RequirePermission`). It never calls other content modules.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([PopulationRecord]),
    SourcesProvenanceModule,
  ],
  controllers: [PopulationController],
  providers: [PopulationRepository, PopulationService],
  exports: [PopulationService],
})
export class PopulationModule {}
