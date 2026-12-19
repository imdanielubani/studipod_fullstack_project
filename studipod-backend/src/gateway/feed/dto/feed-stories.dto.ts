import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { FEED_STORY_RULES as RULES } from '../../../modules/feed/feed.constants';

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateStoryDto {
  @ApiProperty({
    example: ID,
    description:
      'A photo or video from POST /v1/feed/uploads (or a finished direct upload) in the last day.',
  })
  @IsUUID()
  uploadId!: string;

  @ApiPropertyOptional({
    example: 'Day 12 of revision',
    maxLength: RULES.textMax,
    description: 'Optional words shown over the photo or video. Trimmed.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.textMax)
  text?: string;
}
