import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLogModule } from '../audit-log';
import { SourcesProvenanceModule } from '../sources-provenance';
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
 * History and heritage of villages: the timeline of historical events, and landmarks and heritage sites.
 *
 * Depends on `core`, `common`, `audit-log` and the public API of `sources-provenance`
 * (source checks, review queue, `@RequirePermission`). It never calls other content modules.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([HistoricalEvent, Landmark]),
    SourcesProvenanceModule,
    AuditLogModule,
  ],
  controllers: [HistoricalEventsController, LandmarksController],
  providers: [
    VillageLookup,
    SourceReference,
    HistoricalEventsRepository,
    HistoricalEventsService,
    LandmarksRepository,
    LandmarksService,
  ],
  exports: [HistoricalEventsService, LandmarksService],
})
export class HistoryHeritageModule {}
