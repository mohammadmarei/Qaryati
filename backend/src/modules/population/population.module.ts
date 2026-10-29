import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLogModule } from '../audit-log';
import { SourcesProvenanceModule } from '../sources-provenance';
import { PopulationRecord } from './entities/population-record.entity';
import { PopulationController } from './population.controller';
import { PopulationRepository } from './population.repository';
import { PopulationService } from './population.service';

/**
 * Population history of villages: records with a value, a reference year and a source.
 *
 * Depends on `core`, `common`, the public API of `sources-provenance`
 * (source checks, review queue, `@RequirePermission`) and `audit-log`. It never calls other content modules.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([PopulationRecord]),
    SourcesProvenanceModule,
    AuditLogModule,
  ],
  controllers: [PopulationController],
  providers: [PopulationRepository, PopulationService],
  exports: [PopulationService],
})
export class PopulationModule {}
