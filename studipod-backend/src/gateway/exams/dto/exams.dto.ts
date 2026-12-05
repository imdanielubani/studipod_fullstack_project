import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { EXAMS_RULES } from '../exams.constants';

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;
const upper = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

export class DirectoryQueryDto {
  @ApiPropertyOptional({
    example: 'FRCA',
    maxLength: EXAMS_RULES.maxQueryLength,
    description: 'Matches the exam name, its body or its summary (any case, accents ignored).',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(EXAMS_RULES.maxQueryLength)
  q?: string;

  @ApiPropertyOptional({
    example: 'health',
    description: 'A category id from `/exams/filters`. Left out: every category.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  category?: string;

  @ApiPropertyOptional({ example: 'GB', description: 'A country code. Left out: every country.' })
  @IsOptional()
  @Transform(upper)
  @Matches(/^[A-Z]{2}$/)
  country?: string;
}

export class AddMyExamDto {
  @ApiProperty({ example: 'gb-primary-frca', description: 'A listed exam from `/exams`.' })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  examId!: string;
}
