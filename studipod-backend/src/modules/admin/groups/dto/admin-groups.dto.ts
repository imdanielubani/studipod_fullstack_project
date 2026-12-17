import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
  MinLength,
} from 'class-validator';
import { GROUP_RULES, type GroupVisibility } from '../../../groups/groups.constants';
import {
  ADMIN_GROUP_FILTERS,
  ADMIN_GROUP_VISIBILITIES,
  type AdminGroupFilter,
} from '../admin-groups.constants';

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class AdminGroupsQueryDto {
  @ApiPropertyOptional({
    maxLength: GROUP_RULES.searchMaxLength,
    description: 'Group name, or the group admin’s name, email or usr_ reference.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(GROUP_RULES.searchMaxLength)
  search?: string;

  @ApiPropertyOptional({ enum: ADMIN_GROUP_FILTERS, default: 'all' })
  @IsOptional()
  @IsIn(ADMIN_GROUP_FILTERS)
  status?: AdminGroupFilter;

  @ApiPropertyOptional({ example: 'gb-final-frca' })
  @IsOptional()
  @Matches(/^[a-z0-9-]{1,120}$/)
  examId?: string;

  @ApiPropertyOptional({ enum: ADMIN_GROUP_VISIBILITIES })
  @IsOptional()
  @IsIn(ADMIN_GROUP_VISIBILITIES)
  visibility?: GroupVisibility;

  @ApiPropertyOptional({ example: 1, default: 1, minimum: 1, maximum: GROUP_RULES.maxPage })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(GROUP_RULES.maxPage)
  page?: number;
}

export class AdminGroupReasonDto {
  @ApiProperty({
    example: 'Repeated spam in the group chat.',
    maxLength: GROUP_RULES.reasonMax,
    description: 'Why. Recorded in the audit log and the group’s history.',
  })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(GROUP_RULES.reasonMax)
  reason!: string;
}

export class AdminTransferGroupDto extends AdminGroupReasonDto {
  @ApiProperty({ format: 'uuid', description: 'A member of the group: the new group admin.' })
  @IsUUID('all')
  userId!: string;
}

export class AdminResolveGroupReportDto {
  @ApiProperty({
    example: 'Spoke to the group admin; the group name was changed.',
    minLength: 1,
    maxLength: GROUP_RULES.resolutionNoteMax,
    description:
      'What was done. Recorded on the report and in the audit log; never shown to candidates.',
  })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(GROUP_RULES.resolutionNoteMax)
  note!: string;
}
