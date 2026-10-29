// Public API of the history-heritage module. Other modules import from here only.
export * from './history-heritage.module';
export { HistoricalEvent } from './entities/historical-event.entity';
export { Landmark } from './entities/landmark.entity';
export { HistoricalEventsService } from './historical-events/historical-events.service';
export { LandmarksService } from './landmarks/landmarks.service';
