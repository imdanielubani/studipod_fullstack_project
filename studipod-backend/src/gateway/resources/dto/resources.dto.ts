import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { LibraryQueryDto } from '../../../modules/resources/dto/resource-fields.dto';
import {
  RESOURCE_REPORT_REASONS,
  RESOURCE_RULES as RULES,
  RESOURCE_SOURCES,
  type ResourceReportReason,
  type ResourceSource,
} from '../../../modules/resources/resources.constants';

const toBoolean = ({ value }: TransformFnParams): unknown =>
  value === 'true' || value === true ? true : value === 'false' || value === false ? false : value;
const emptyToUndefined = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export class CandidateLibraryQueryDto extends LibraryQueryDto {
  @ApiPropertyOptional({
    enum: RESOURCE_SOURCES,
    description: 'studipod: added by the StudiPod team; community: added by candidates.',
  })
  @IsOptional()
  @IsIn(RESOURCE_SOURCES)
  source?: ResourceSource;

  @ApiPropertyOptional({
    example: true,
    default: false,
    description:
      'Only resources for the candidate’s My exams (or their whole categories). The webapp selects it by default.',
  })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  myExams?: boolean;
}

export class ReportResourceDto {
  @ApiProperty({ enum: RESOURCE_REPORT_REASONS, example: 'spam' })
  @IsIn(RESOURCE_REPORT_REASONS)
  reason!: ResourceReportReason;

  @ApiPropertyOptional({
    example: 'It is an advert for a paid course, not study notes.',
    maxLength: RULES.reportDetailsMax,
    description: 'What is wrong. Required when the reason is "other".',
  })
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(RULES.reportDetailsMax)
  details?: string;
}
