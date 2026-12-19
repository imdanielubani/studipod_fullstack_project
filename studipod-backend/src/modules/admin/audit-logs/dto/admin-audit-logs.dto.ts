import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { AUDIT_LOG_RULES as RULES } from '../admin-audit-logs.constants';
import {
  AUDIT_AREA_KEYS,
  AUDIT_TARGET_KEYS,
  type AuditArea,
  type AuditTargetType,
} from '../audit-log-views';

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() || undefined : value;

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** The filters shared by the list and the CSV export. */
export class AuditLogFiltersDto {
  @ApiPropertyOptional({
    maxLength: RULES.searchMaxLength,
    description: 'Email entered on a form, the event name, or the administrator’s name or email.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.searchMaxLength)
  q?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Only what this administrator did.' })
  @IsOptional()
  @IsUUID('all')
  administratorId?: string;

  @ApiPropertyOptional({ enum: AUDIT_AREA_KEYS, description: 'The part of the console.' })
  @IsOptional()
  @IsIn(AUDIT_AREA_KEYS)
  area?: AuditArea;

  @ApiPropertyOptional({ enum: ['success', 'failure'] })
  @IsOptional()
  @IsIn(['success', 'failure'])
  outcome?: 'success' | 'failure';

  @ApiPropertyOptional({ example: '2026-12-01', description: 'First day (UTC), inclusive.' })
  @IsOptional()
  @Matches(DAY, { message: 'from must be a date like 2026-12-01' })
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-19', description: 'Last day (UTC), inclusive.' })
  @IsOptional()
  @Matches(DAY, { message: 'to must be a date like 2026-12-19' })
  to?: string;

  @ApiPropertyOptional({
    enum: AUDIT_TARGET_KEYS,
    description: 'What the event was about. Use with targetId.',
  })
  @ValidateIf(
    (dto: AuditLogFiltersDto) => dto.targetType !== undefined || dto.targetId !== undefined,
  )
  @IsIn(AUDIT_TARGET_KEYS)
  targetType?: AuditTargetType;

  @ApiPropertyOptional({ example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' })
  @ValidateIf(
    (dto: AuditLogFiltersDto) => dto.targetType !== undefined || dto.targetId !== undefined,
  )
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  targetId?: string;
}

export class AuditLogQueryDto extends AuditLogFiltersDto {
  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: RULES.maxPage })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(RULES.maxPage)
  page?: number;

  @ApiPropertyOptional({ default: RULES.pageSize, minimum: 1, maximum: RULES.maxPageSize })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(RULES.maxPageSize)
  pageSize?: number;
}
