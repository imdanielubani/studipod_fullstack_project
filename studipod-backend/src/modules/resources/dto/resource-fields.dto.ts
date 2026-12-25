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
import {
  RESOURCE_KINDS,
  RESOURCE_RULES as RULES,
  RESOURCE_SORTS,
  type ResourceKind,
  type ResourceSort,
} from '../resources.constants';

// Request bodies and queries shared by the candidate and admin Resource library routes.

export const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;
const emptyToUndefined = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;
const CATALOGUE_ID = /^[a-z0-9-]{1,120}$/;

export class StartResourceUploadDto {
  @ApiProperty({
    example: 'Sepsis notes.pdf',
    maxLength: RULES.fileNameMax,
    description:
      'The chosen file’s name. Its extension decides the type: .pdf, .doc, .docx, .ppt or .pptx.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(RULES.fileNameMax)
  fileName!: string;

  @ApiProperty({
    example: 482_113,
    minimum: 1,
    maximum: RULES.maxBytes,
    description: 'Exact size in bytes.',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  // Over the limit answers 413 resources.file_too_large (from the service), not a 400.
  @Max(Number.MAX_SAFE_INTEGER)
  sizeBytes!: number;

  @ApiPropertyOptional({
    example: 'application/pdf',
    maxLength: 120,
    description:
      'The type the browser gives the file, if any. Must fit the extension (or be empty or application/octet-stream).',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  contentType?: string;
}

export class ResourceDetailsDto {
  @ApiProperty({
    example: 'Sepsis First Hour Notes',
    minLength: RULES.titleMin,
    maxLength: RULES.titleMax,
  })
  @Transform(trim)
  @IsString()
  @MinLength(RULES.titleMin)
  @MaxLength(RULES.titleMax)
  title!: string;

  @ApiPropertyOptional({
    example: 'My summary of the first hour bundle, with practice questions.',
    maxLength: RULES.descriptionMax,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.descriptionMax)
  description?: string;
}

export class CreateResourceDto extends ResourceDetailsDto {
  @ApiProperty({
    format: 'uuid',
    description: 'The finished upload from POST …/resources/uploads, after the PUT.',
  })
  @IsUUID('all')
  uploadId!: string;

  @ApiPropertyOptional({
    example: 'gb-plab-1',
    description: 'The exam it is for. Give this or `categoryId`, not both.',
  })
  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(CATALOGUE_ID)
  examId?: string;

  @ApiPropertyOptional({
    example: 'health',
    description: 'A whole exam category it is for. Give this or `examId`, not both.',
  })
  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(/^[a-z0-9-]{1,60}$/)
  categoryId?: string;

  @ApiPropertyOptional({
    example: 'Cardiology',
    maxLength: RULES.topicMax,
    description: 'Optional, with an exam: a subject from its syllabus (the exam’s `topics`).',
  })
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(RULES.topicMax)
  topic?: string;
}

export class UpdateResourceDto {
  @ApiPropertyOptional({
    example: 'Sepsis First Hour Notes',
    minLength: RULES.titleMin,
    maxLength: RULES.titleMax,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(RULES.titleMin)
  @MaxLength(RULES.titleMax)
  title?: string;

  @ApiPropertyOptional({
    example: 'Updated with the latest guidance.',
    maxLength: RULES.descriptionMax,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.descriptionMax)
  description?: string;
}

export class PageQueryDto {
  @ApiPropertyOptional({ example: 1, default: 1, minimum: 1, maximum: 10_000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page?: number;

  @ApiPropertyOptional({
    example: RULES.pageSize,
    default: RULES.pageSize,
    minimum: 1,
    maximum: RULES.maxPageSize,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(RULES.maxPageSize)
  pageSize?: number;
}

export class LibraryQueryDto extends PageQueryDto {
  @ApiPropertyOptional({
    maxLength: RULES.searchMax,
    description: 'Words in the title or description.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.searchMax)
  search?: string;

  @ApiPropertyOptional({
    example: 'gb-plab-1',
    description: 'Resources for this exam, and for its whole category.',
  })
  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(CATALOGUE_ID)
  examId?: string;

  @ApiPropertyOptional({
    example: 'health',
    description: 'Resources for this category, and for any exam in it.',
  })
  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(/^[a-z0-9-]{1,60}$/)
  categoryId?: string;

  @ApiPropertyOptional({
    enum: RESOURCE_KINDS,
    description: 'pdf, word (.doc, .docx) or powerpoint (.ppt, .pptx).',
  })
  @IsOptional()
  @IsIn(RESOURCE_KINDS)
  type?: ResourceKind;

  @ApiPropertyOptional({ enum: RESOURCE_SORTS, default: 'newest' })
  @IsOptional()
  @IsIn(RESOURCE_SORTS)
  sort?: ResourceSort;
}

export class ReasonDto {
  @ApiProperty({
    example: 'Shares questions from a live paper.',
    minLength: RULES.reasonMin,
    maxLength: RULES.reasonMax,
    description: 'Why. Recorded in the audit log.',
  })
  @Transform(trim)
  @IsString()
  @MinLength(RULES.reasonMin)
  @MaxLength(RULES.reasonMax)
  reason!: string;
}
