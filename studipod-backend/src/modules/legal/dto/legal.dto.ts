import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { LEGAL_RULES as RULES } from '../legal.constants';

export class SaveLegalDraftDto {
  @ApiProperty({ example: 'Terms of service', minLength: 1, maxLength: RULES.titleMax })
  @IsString()
  @MinLength(1)
  @MaxLength(RULES.titleMax)
  title!: string;

  @ApiProperty({
    example: '## 1. Who we are\n\nStudiPod helps candidates **study together**.',
    description: `Markdown: headings (##, ###), paragraphs, lists, links and **bold** or _italic_. Raw HTML is shown as text. At most ${RULES.bodyMaxBytes} bytes (UTF-8).`,
  })
  @IsString()
  @MinLength(1)
  body!: string;

  @ApiPropertyOptional({
    example: 4,
    description:
      'The draft revision you started from. When someone else saved since, the save is refused (409) so their changes are not lost.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  revision?: number;
}

export class PublishLegalDto {
  @ApiProperty({ example: 5, description: 'The draft revision you reviewed.' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  revision!: number;

  @ApiPropertyOptional({ example: 'Clearer wording on cancellations.', maxLength: RULES.noteMax })
  @IsOptional()
  @IsString()
  @MaxLength(RULES.noteMax)
  note?: string;

  @ApiPropertyOptional({
    example: false,
    default: false,
    description:
      'Terms of service and Privacy policy only: also tell every active candidate (in-app and email).',
  })
  @IsOptional()
  @IsBoolean()
  notifyUsers?: boolean;
}

export class RestoreLegalVersionDto {
  @ApiPropertyOptional({ example: 5, description: 'The draft revision you started from.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  revision?: number;
}

export class LegalVersionsQueryDto {
  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(RULES.maxPage)
  page?: number;

  @ApiPropertyOptional({
    example: RULES.pageSize,
    default: RULES.pageSize,
    maximum: RULES.maxPageSize,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(RULES.maxPageSize)
  pageSize?: number;
}
