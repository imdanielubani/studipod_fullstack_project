import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { FEED_COLLECTION_RULES as RULES } from '../feed-collections.rules';

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateCollectionDto {
  @ApiProperty({
    example: 'Physics notes',
    minLength: 1,
    maxLength: RULES.titleMax,
    description: 'Trimmed. Unique among the candidate’s collections, whatever the case.',
  })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(RULES.titleMax)
  title!: string;

  @ApiProperty({
    type: [String],
    example: [ID],
    maxItems: RULES.maxPosts,
    description:
      'The candidate’s own posts and reels, in order (not removed ones). May be empty; the same id twice keeps its first place.',
  })
  @IsArray()
  @ArrayMaxSize(RULES.maxPosts)
  @IsUUID('all', { each: true })
  postIds!: string[];
}

export class UpdateCollectionDto {
  @ApiPropertyOptional({ example: 'Physics notes', minLength: 1, maxLength: RULES.titleMax })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(RULES.titleMax)
  title?: string;

  @ApiPropertyOptional({
    type: [String],
    example: [ID],
    maxItems: RULES.maxPosts,
    description:
      'The full, ordered list after the change. Leave out to keep the posts as they are.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(RULES.maxPosts)
  @IsUUID('all', { each: true })
  postIds?: string[];
}
