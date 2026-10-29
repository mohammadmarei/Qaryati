import { Module } from '@nestjs/common';
import { DataQualityController } from './data-quality.controller';
import { DataQualityRepository } from './data-quality.repository';
import { DataQualityService } from './data-quality.service';

/**
 * Data-quality reports: conflicting values, suspicious values and missing data across all villages
 * (ADR-0008). A read-side module like `village-profile`: it reads the content, review and audit tables
 * and changes nothing. No other module depends on it, so it adds no cycle.
 *
 * Depends on `core`, `common`, the permission layer of `sources-provenance` and the region of `geo-provider`.
 */
@Module({
  controllers: [DataQualityController],
  providers: [DataQualityRepository, DataQualityService],
})
export class DataQualityModule {}
