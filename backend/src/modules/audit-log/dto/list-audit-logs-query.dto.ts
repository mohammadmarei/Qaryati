import { Type } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsOptional, Matches, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../common';
import { AUDIT_ACTIONS, type AuditAction } from '../audit-actions';

export const AUDIT_LOG_SORT_FIELDS = ['createdAt', 'id'] as const;
export type AuditLogSortField = (typeof AUDIT_LOG_SORT_FIELDS)[number];

/**
 * `GET /audit-logs?entityType=source&entityId=12` (history of one record),
 * `?userId=3` (what one user changed), `?action=delete&from=2026-10-01T00:00:00Z`.
 */
export class ListAuditLogsQueryDto extends PaginationQueryDto {
  /** Resource name as used in the permission policy, e.g. `source`, `population-record`. */
  @IsOptional()
  @Matches(/^[a-z][a-z-]{0,99}$/, { message: 'entityType must be a resource name such as source or population-record' })
  entityType?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  entityId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  userId?: number;

  @IsOptional()
  @IsIn(AUDIT_ACTIONS)
  action?: AuditAction;

  /** Entries at or after this moment (ISO 8601). */
  @IsOptional()
  @IsISO8601({ strict: true })
  from?: string;

  /** Entries at or before this moment (ISO 8601). */
  @IsOptional()
  @IsISO8601({ strict: true })
  to?: string;
}
