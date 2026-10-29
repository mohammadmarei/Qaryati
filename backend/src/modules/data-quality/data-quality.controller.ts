import { Controller, Get, Query } from '@nestjs/common';
import type { Paginated } from '../../common';
import { RequirePermission } from '../sources-provenance';
import { DataQualityService } from './data-quality.service';
import type { ConflictGroup, DataIssue, DataQualitySummary, IncompleteVillage } from './dto/data-quality.response';
import { ListConflictsQueryDto, ListIncompleteQueryDto, ListIssuesQueryDto } from './dto/data-quality-queries.dto';

/**
 * `/api/v1/data-quality` — read-only reports for the people who curate the data
 * (editors, reviewers, admins). Fixes go through the normal APIs: a reviewer
 * resolves a conflict with `PATCH /verifications/{id}`, an editor fills a gap
 * through the owning module.
 */
@Controller('data-quality')
export class DataQualityController {
  constructor(private readonly quality: DataQualityService) {}

  @Get('summary')
  @RequirePermission('data-quality', 'read')
  summary(): Promise<DataQualitySummary> {
    return this.quality.summary();
  }

  @Get('conflicts')
  @RequirePermission('data-quality', 'read')
  conflicts(@Query() query: ListConflictsQueryDto): Promise<Paginated<ConflictGroup>> {
    return this.quality.conflicts(query);
  }

  @Get('issues')
  @RequirePermission('data-quality', 'read')
  issues(@Query() query: ListIssuesQueryDto): Promise<Paginated<DataIssue>> {
    return this.quality.issues(query);
  }

  @Get('incomplete')
  @RequirePermission('data-quality', 'read')
  incomplete(@Query() query: ListIncompleteQueryDto): Promise<Paginated<IncompleteVillage>> {
    return this.quality.incomplete(query);
  }
}
