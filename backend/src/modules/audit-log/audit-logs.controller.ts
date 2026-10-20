import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import type { Paginated } from '../../common';
import { RequirePermission } from '../sources-provenance/permissions';
import { AuditLogService } from './audit-log.service';
import type { AuditLogResponse } from './dto/audit-log.response';
import { ListAuditLogsQueryDto } from './dto/list-audit-logs-query.dto';

/**
 * `/api/v1/audit-logs` — read-only. Entries are written by the modules that
 * make the changes; there is no endpoint to create, edit or delete them.
 */
@Controller('audit-logs')
export class AuditLogsController {
  constructor(private readonly audit: AuditLogService) {}

  @Get()
  @RequirePermission('audit-log', 'read')
  list(@Query() query: ListAuditLogsQueryDto): Promise<Paginated<AuditLogResponse>> {
    return this.audit.list(query);
  }

  @Get(':id')
  @RequirePermission('audit-log', 'read')
  get(@Param('id', ParseIntPipe) id: number): Promise<AuditLogResponse> {
    return this.audit.get(id);
  }
}
