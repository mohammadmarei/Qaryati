import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../../common';
import { CONTENT_RESOURCES, type ContentResource } from '../../permissions/permission-policy';
import { VERIFICATION_STATUSES, type VerificationStatus } from '../verification-status';

export const VERIFICATION_SORT_FIELDS = ['id', 'verifiedAt'] as const;
export type VerificationSortField = (typeof VERIFICATION_SORT_FIELDS)[number];

/** `GET /verifications?status=pending&entityType=population-record` (the review queue). */
export class ListVerificationsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(VERIFICATION_STATUSES)
  status?: VerificationStatus;

  @IsOptional()
  @IsIn(CONTENT_RESOURCES)
  entityType?: ContentResource;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  entityId?: number;
}
