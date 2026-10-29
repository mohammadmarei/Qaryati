import { Transform, Type } from 'class-transformer';
import { ArrayUnique, IsIn, IsInt, IsOptional, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../common';
import {
  CHECKS,
  CONFLICT_STATUSES,
  CONFLICT_TYPES,
  MISSING_FIELDS,
  type CheckName,
  type ConflictStatus,
  type ConflictType,
  type MissingField,
} from '../data-quality-rules';

const toList = ({ value }: { value: unknown }) =>
  typeof value === 'string'
    ? value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : value;

class VillageFilterDto extends PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  villageId?: number;
}

/** `GET /data-quality/conflicts?type=population-record&status=open&villageId=12` */
export class ListConflictsQueryDto extends VillageFilterDto {
  @IsOptional()
  @IsIn(CONFLICT_TYPES)
  type?: ConflictType;

  @IsOptional()
  @IsIn(CONFLICT_STATUSES)
  status?: ConflictStatus;
}

/** `GET /data-quality/issues?check=population-jump&villageId=12` */
export class ListIssuesQueryDto extends VillageFilterDto {
  @IsOptional()
  @IsIn(CHECKS)
  check?: CheckName;
}

/** `GET /data-quality/incomplete?missing=elevation,coordinates&governorateId=4` */
export class ListIncompleteQueryDto extends PaginationQueryDto {
  /** Villages missing **all** of these (comma-separated). Without it: villages missing at least one field. */
  @IsOptional()
  @Transform(toList)
  @ArrayUnique()
  @IsIn(MISSING_FIELDS, { each: true })
  missing?: MissingField[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  governorateId?: number;
}
