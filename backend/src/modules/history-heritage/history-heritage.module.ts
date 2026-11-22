import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLogModule } from '../audit-log';
import { SourcesProvenanceModule } from '../sources-provenance';
import { CulturalPracticesController } from './cultural-practices/cultural-practices.controller';
import { CulturalPracticesRepository } from './cultural-practices/cultural-practices.repository';
import { CulturalPracticesService } from './cultural-practices/cultural-practices.service';
import { CulturalPractice } from './entities/cultural-practice.entity';
import { HistoricalEvent } from './entities/historical-event.entity';
import { Landmark } from './entities/landmark.entity';
import { HistoricalEventsController } from './historical-events/historical-events.controller';
import { HistoricalEventsRepository } from './historical-events/historical-events.repository';
import { HistoricalEventsService } from './historical-events/historical-events.service';
import { LandmarksController } from './landmarks/landmarks.controller';
import { LandmarksRepository } from './landmarks/landmarks.repository';
import { LandmarksService } from './landmarks/landmarks.service';
import { SourceReference } from './support/source-reference';
import { VillageLookup } from './support/village-lookup';

/**
 * History and heritage of villages: the timeline of historical events, landmarks and heritage sites, and
 * cultural characteristics (crafts, foods, agricultural practices, customs).
 *
 * Depends on `core`, `common`, `audit-log` and the public API of `sources-provenance`
 * (source checks, review queue, `@RequirePermission`). It never calls other content modules.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([HistoricalEvent, Landmark, CulturalPractice]),
    SourcesProvenanceModule,
    AuditLogModule,
  ],
  controllers: [HistoricalEventsController, LandmarksController, CulturalPracticesController],
  providers: [
    VillageLookup,
    SourceReference,
    HistoricalEventsRepository,
    HistoricalEventsService,
    LandmarksRepository,
    LandmarksService,
    CulturalPracticesRepository,
    CulturalPracticesService,
  ],
  exports: [HistoricalEventsService, LandmarksService, CulturalPracticesService],
})
export class HistoryHeritageModule {}
