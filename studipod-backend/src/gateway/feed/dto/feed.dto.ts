import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  COLLECTION_REPORT_REASONS,
  COMMENT_REPORT_REASONS,
  FEED_ASPECTS,
  FEED_AUDIENCES,
  FEED_CANDIDATE_RULES as RULES,
  POST_REPORT_REASONS,
  type FeedAspect,
  type FeedAudienceName,
  type FeedReportReason,
} from '../../../modules/feed/feed.constants';

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const EXAM_ID = /^[a-z0-9-]{1,120}$/;
const CURSOR = /^[A-Za-z0-9_-]{1,200}$/;
const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CursorQueryDto {
  @ApiPropertyOptional({
    description: 'The `nextCursor` of the previous page. Leave out for the first page.',
  })
  @IsOptional()
  @Matches(CURSOR)
  cursor?: string;
}

export class HomeQueryDto extends CursorQueryDto {
  @ApiPropertyOptional({ example: 10, minimum: 1, maximum: RULES.maxPageSize })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(RULES.maxPageSize)
  limit?: number;
}

export class NewCountQueryDto {
  @ApiProperty({
    example: '2026-12-18T09:00:00.000Z',
    description: 'When the candidate loaded the feed: posts that went live after it count.',
  })
  @IsISO8601({ strict: true })
  since!: string;
}

export class ReelsQueryDto extends CursorQueryDto {
  @ApiPropertyOptional({ enum: ['forYou', 'partners'], default: 'forYou' })
  @IsOptional()
  @IsIn(['forYou', 'partners'])
  tab?: 'forYou' | 'partners';
}

export class ConnectionsQueryDto {
  @ApiProperty({ enum: ['followers', 'following'] })
  @IsIn(['followers', 'following'])
  kind!: 'followers' | 'following';

  @ApiPropertyOptional({ example: 1, default: 1, minimum: 1, maximum: 500 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  page?: number;

  @ApiPropertyOptional({ example: 'Chidi', description: 'Part of a name.' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  q?: string;
}

class AudienceFields {
  @ApiProperty({
    enum: FEED_AUDIENCES,
    example: 'exam',
    description:
      '`exam`: people preparing for `examIds` (from My exams). `partners`: study partners. `everyone`: every candidate.',
  })
  @IsIn(FEED_AUDIENCES)
  audience!: FeedAudienceName;

  @ApiProperty({
    type: [String],
    example: ['gb-final-frca'],
    description: 'Audience `exam` only: 1 or more exams from My exams. Ignored otherwise.',
  })
  @IsArray()
  @ArrayMaxSize(RULES.maxExams)
  @Matches(EXAM_ID, { each: true })
  examIds!: string[];

  @ApiProperty({ example: false })
  @IsBoolean()
  commentsOff!: boolean;
}

export class StartDirectUploadDto {
  @ApiProperty({
    enum: Object.keys(RULES.directVideoTypes),
    example: 'video/mp4',
    description: 'The video’s type. The PUT must send the same `Content-Type`.',
  })
  @IsString()
  @MaxLength(100)
  contentType!: string;

  @ApiProperty({
    example: 48_000_000,
    minimum: 1,
    maximum: RULES.videoMaxBytes,
    description: 'The exact size of the file, in bytes.',
  })
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  sizeBytes!: number;

  @ApiPropertyOptional({ example: 'bohr-effect.mp4', maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  fileName?: string;
}

export class PostMediaDto {
  @ApiProperty({ example: ID, description: 'An upload from POST /v1/feed/uploads.' })
  @IsUUID()
  uploadId!: string;

  @ApiProperty({ example: 'Handwritten notes on the oxygen cascade.', maxLength: RULES.altMax })
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.altMax)
  alt!: string;
}

export class CreatePostDto extends AudienceFields {
  @ApiProperty({
    example: 'My one-page summary of ultrasound physics.',
    maxLength: RULES.captionMax,
  })
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.captionMax)
  caption!: string;

  @ApiProperty({ enum: FEED_ASPECTS, example: '4:5' })
  @IsIn(FEED_ASPECTS)
  aspect!: FeedAspect;

  @ApiProperty({ type: [PostMediaDto], maxItems: RULES.maxMedia })
  @IsArray()
  @ArrayMaxSize(RULES.maxMedia)
  @ValidateNested({ each: true })
  @Type(() => PostMediaDto)
  media!: PostMediaDto[];
}

export class CreateReelDto extends AudienceFields {
  @ApiProperty({ example: ID, description: 'A video upload from POST /v1/feed/uploads.' })
  @IsUUID()
  uploadId!: string;

  @ApiProperty({ example: 'Three ways to remember the Bohr effect.', maxLength: RULES.captionMax })
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.captionMax)
  caption!: string;

  @ApiProperty({ example: 0, description: 'Where the reel starts in the video, in milliseconds.' })
  @IsInt()
  @Min(0)
  startMs!: number;

  @ApiProperty({
    example: 42000,
    description: `Where it ends. ${RULES.reelMinSeconds} to ${RULES.reelMaxSeconds} seconds after the start.`,
  })
  @IsInt()
  @Min(1)
  endMs!: number;
}

export class MediaAltDto {
  @ApiProperty({ example: ID })
  @IsUUID()
  mediaId!: string;

  @ApiProperty({ example: 'A labelled diagram of the brachial plexus.', maxLength: RULES.altMax })
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.altMax)
  alt!: string;
}

/** One photo or video of an edited post: an existing one to keep, or a new upload. */
export class EditMediaDto {
  @ApiPropertyOptional({
    example: ID,
    description: 'Keep this photo or video of the post. Give this or `uploadId`, not both.',
  })
  @ValidateIf((item: EditMediaDto) => item.uploadId === undefined || item.mediaId !== undefined)
  @IsUUID()
  mediaId?: string;

  @ApiPropertyOptional({
    example: ID,
    description: 'Add a new upload from POST /v1/feed/uploads. Give this or `mediaId`, not both.',
  })
  @ValidateIf((item: EditMediaDto) => item.mediaId === undefined || item.uploadId !== undefined)
  @IsUUID()
  uploadId?: string;

  @ApiProperty({ example: 'Handwritten notes on the oxygen cascade.', maxLength: RULES.altMax })
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.altMax)
  alt!: string;
}

export class UpdatePostDto {
  @ApiPropertyOptional({ maxLength: RULES.captionMax })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.captionMax)
  caption?: string;

  @ApiPropertyOptional({ enum: FEED_AUDIENCES })
  @IsOptional()
  @IsIn(FEED_AUDIENCES)
  audience?: FeedAudienceName;

  @ApiPropertyOptional({ type: [String], example: ['gb-final-frca'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(RULES.maxExams)
  @Matches(EXAM_ID, { each: true })
  examIds?: string[];

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  commentsOff?: boolean;

  @ApiPropertyOptional({ type: [MediaAltDto], description: 'New words for screen readers.' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(RULES.maxMedia)
  @ValidateNested({ each: true })
  @Type(() => MediaAltDto)
  alts?: MediaAltDto[];

  @ApiPropertyOptional({
    type: [EditMediaDto],
    maxItems: RULES.maxMedia,
    description:
      'Posts only, not reels: the full, ordered list of photos and videos after the change. Existing ones left out are deleted with their files; new uploads are added. When given, its `alt` words are used and `alts` is ignored. The post must still have a caption or at least one photo or video.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(RULES.maxMedia)
  @ValidateNested({ each: true })
  @Type(() => EditMediaDto)
  media?: EditMediaDto[];
}

export class AddCommentDto {
  @ApiProperty({ example: 'Could you add aliasing?', maxLength: RULES.commentMax })
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.commentMax)
  text!: string;

  @ApiPropertyOptional({
    example: ID,
    description: 'The comment it answers. A reply to a reply joins the same thread.',
  })
  @IsOptional()
  @IsUUID()
  parentId?: string;
}

export class DismissDto {
  @ApiProperty({
    enum: ['hide', 'notInterested'],
    description: '`hide`: "Hide post". `notInterested`: fewer like it.',
  })
  @IsIn(['hide', 'notInterested'])
  kind!: 'hide' | 'notInterested';
}

export class FeedReportDto {
  @ApiProperty({
    enum: ['post', 'comment', 'collection', 'story'],
    description:
      'A post or reel, a comment, a profile collection (reported for its title), or a partner’s story.',
  })
  @IsIn(['post', 'comment', 'collection', 'story'])
  type!: 'post' | 'comment' | 'collection' | 'story';

  @ApiProperty({ example: ID })
  @IsUUID()
  id!: string;

  @ApiProperty({
    enum: POST_REPORT_REASONS,
    description: `Posts, reels and stories: ${POST_REPORT_REASONS.join(', ')}. Comments: ${COMMENT_REPORT_REASONS.join(', ')}. Collections: ${COLLECTION_REPORT_REASONS.join(', ')}.`,
  })
  @IsIn(POST_REPORT_REASONS)
  reason!: FeedReportReason;

  @ApiPropertyOptional({ maxLength: RULES.reportNoteMax })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.reportNoteMax)
  note?: string;
}
