import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  ArrayMinSize,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { SEARCH_RULES, SEARCH_TYPES, type SearchType } from '../search.constants';

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

/** "people,groups" (or the parameter repeated) as a list without blanks or repeats. */
const toList = ({ value }: TransformFnParams): unknown => {
  const raw: unknown[] = Array.isArray(value) ? (value as unknown[]) : [value];
  const parts = raw
    .flatMap((part): unknown[] => (typeof part === 'string' ? part.split(',') : [part]))
    .map((part): unknown => (typeof part === 'string' ? part.trim() : part))
    .filter((part) => part !== '');
  return [...new Set(parts)];
};

export class SearchQueryDto {
  @ApiProperty({
    example: 'pharm',
    minLength: SEARCH_RULES.minLength,
    maxLength: SEARCH_RULES.maxLength,
    description:
      'What to find, 2 to 100 characters after trimming. Any case; accents are ignored on people’s names, exams and posts. Every word must appear.',
  })
  @Transform(trim)
  @IsString()
  @MinLength(SEARCH_RULES.minLength)
  @MaxLength(SEARCH_RULES.maxLength)
  q!: string;

  @ApiPropertyOptional({
    example: 'people,groups',
    description: `Which sections, comma separated: ${SEARCH_TYPES.join(', ')}. Left out: all of them.`,
    type: String,
  })
  @IsOptional()
  @Transform(toList)
  @ArrayMinSize(1)
  @IsIn(SEARCH_TYPES, { each: true })
  types?: SearchType[];

  @ApiPropertyOptional({
    example: SEARCH_RULES.defaultLimit,
    minimum: 1,
    maximum: SEARCH_RULES.maxLimit,
    default: SEARCH_RULES.defaultLimit,
    description: 'Results per section.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(SEARCH_RULES.maxLimit)
  limit?: number;

  @ApiPropertyOptional({
    example: '5',
    description:
      'A section’s `nextCursor`, to show more of that section. Needs exactly one section in `types`.',
  })
  @IsOptional()
  @Matches(/^\d{1,3}$/)
  cursor?: string;
}
