import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { LibraryQueryDto, trim } from '../../../resources/dto/resource-fields.dto';
import { RESOURCE_RULES as RULES } from '../../../resources/resources.constants';

export const ADMIN_RESOURCE_SOURCES = ['admin', 'user'] as const;
export type AdminResourceSource = (typeof ADMIN_RESOURCE_SOURCES)[number];

export const ADMIN_RESOURCE_FILTERS = ['all', 'live', 'removed', 'reported'] as const;
export type AdminResourceFilter = (typeof ADMIN_RESOURCE_FILTERS)[number];

export class AdminResourcesQueryDto extends LibraryQueryDto {
  @ApiPropertyOptional({
    enum: ADMIN_RESOURCE_SOURCES,
    description: 'admin: StudiPod team resources; user: added by candidates.',
  })
  @IsOptional()
  @IsIn(ADMIN_RESOURCE_SOURCES)
  source?: AdminResourceSource;

  @ApiPropertyOptional({
    enum: ADMIN_RESOURCE_FILTERS,
    default: 'all',
    description: '`reported`: resources with an open report (Reported resources).',
  })
  @IsOptional()
  @IsIn(ADMIN_RESOURCE_FILTERS)
  status?: AdminResourceFilter;

  @ApiPropertyOptional({
    maxLength: RULES.searchMax,
    description: 'The uploader’s first name, last name or email.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.searchMax)
  uploader?: string;
}

export class AdminResolveResourceReportDto {
  @ApiProperty({
    example: 'Checked the file: it is genuine study notes. No action needed.',
    maxLength: RULES.noteMax,
    description: 'What was done. Never shown to candidates.',
  })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(RULES.noteMax)
  note!: string;
}
