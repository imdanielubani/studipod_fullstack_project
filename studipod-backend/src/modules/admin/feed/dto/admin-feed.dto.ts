import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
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
  MinLength,
} from 'class-validator';
import { FEED_COLLECTION_TITLE_MAX } from '../../../feed/feed.constants';
import {
  ACCESS_TABS,
  ACTIVITY_TABS,
  COLLECTION_TABS,
  COMMENT_TABS,
  CONTENT_KINDS,
  CONTENT_TABS,
  DECISION_KINDS,
  ENDS_RANGES,
  FEED_RULES as RULES,
  PHOTO_TABS,
  POSTED_RANGES,
  STORY_TABS,
  WHEN_RANGES,
  type AccessTab,
  type ActivityTab,
  type CollectionTab,
  type CommentTab,
  type ContentKind,
  type ContentTab,
  type DecisionKind,
  type EndsRange,
  type PauseDays,
  type PhotoTab,
  type StoryTab,
  type PostedRange,
  type WhenRange,
} from '../admin-feed.constants';

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const UUID_OR = (words: string) =>
  new RegExp(`^(${words}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$`, 'i');
/** "all", "everyone" or a catalogue exam id, which is a slug ("gb-final-frca"). */
const EXAM_SLUG = /^[a-z0-9-]{1,120}$/;

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;
const emptyToUndefined = ({ value }: TransformFnParams): unknown => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};
const toBoolean = ({ value }: TransformFnParams): unknown =>
  value === 'true' ? true : value === 'false' ? false : value;

// ─── Lists ─────────────────────────────────────────────────────────────────────────────────

export class FeedPageQueryDto {
  @ApiPropertyOptional({
    example: 'Sarah',
    maxLength: RULES.searchMaxLength,
    description: 'Words in the text, the author’s full name, or the number (POST-3121).',
  })
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(RULES.searchMaxLength)
  q?: string;

  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({
    example: RULES.defaultPageSize,
    default: RULES.defaultPageSize,
    maximum: RULES.maxPageSize,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(RULES.maxPageSize)
  pageSize?: number;
}

export class ContentQueryDto extends FeedPageQueryDto {
  @ApiProperty({ enum: CONTENT_KINDS, example: 'post' })
  @IsIn(CONTENT_KINDS)
  kind!: ContentKind;

  @ApiPropertyOptional({ enum: CONTENT_TABS, default: 'all' })
  @IsOptional()
  @IsIn(CONTENT_TABS)
  tab?: ContentTab;

  @ApiPropertyOptional({
    example: 'all',
    default: 'all',
    description: '"all", "everyone" (shared with everyone) or an exam id ("gb-final-frca").',
  })
  @IsOptional()
  @Matches(EXAM_SLUG, { message: 'sharedWith must be all, everyone, partners or an exam id' })
  sharedWith?: string;

  @ApiPropertyOptional({ enum: POSTED_RANGES, default: 'any' })
  @IsOptional()
  @IsIn(POSTED_RANGES)
  posted?: PostedRange;
}

export class CommentsQueryDto extends FeedPageQueryDto {
  @ApiPropertyOptional({ enum: COMMENT_TABS, default: 'all' })
  @IsOptional()
  @IsIn(COMMENT_TABS)
  tab?: CommentTab;

  @ApiPropertyOptional({
    enum: ['all', ...CONTENT_KINDS],
    default: 'all',
    description: 'Comments on posts, reels or both.',
  })
  @IsOptional()
  @IsIn(['all', ...CONTENT_KINDS])
  where?: 'all' | ContentKind;

  @ApiPropertyOptional({ enum: POSTED_RANGES, default: 'any' })
  @IsOptional()
  @IsIn(POSTED_RANGES)
  posted?: PostedRange;
}

export class PhotosQueryDto extends FeedPageQueryDto {
  @ApiPropertyOptional({ enum: PHOTO_TABS, default: 'all' })
  @IsOptional()
  @IsIn(PHOTO_TABS)
  tab?: PhotoTab;

  @ApiPropertyOptional({
    example: 'all',
    default: 'all',
    description: '"all", "everyone" (shared with everyone) or an exam id ("gb-final-frca").',
  })
  @IsOptional()
  @Matches(EXAM_SLUG, { message: 'sharedWith must be all, everyone, partners or an exam id' })
  sharedWith?: string;

  @ApiPropertyOptional({ enum: POSTED_RANGES, default: 'any' })
  @IsOptional()
  @IsIn(POSTED_RANGES)
  posted?: PostedRange;
}

/** `q` matches words in the title, the owner’s full name, or the number (COLLECTION-42). */
export class CollectionsQueryDto extends FeedPageQueryDto {
  @ApiPropertyOptional({ enum: COLLECTION_TABS, default: 'all' })
  @IsOptional()
  @IsIn(COLLECTION_TABS)
  tab?: CollectionTab;
}

/** `q` matches the story’s words, the owner’s full name, or the number (STORY-12). */
export class StoriesQueryDto extends FeedPageQueryDto {
  @ApiPropertyOptional({ enum: STORY_TABS, default: 'all' })
  @IsOptional()
  @IsIn(STORY_TABS)
  tab?: StoryTab;
}

export class AccessQueryDto extends FeedPageQueryDto {
  @ApiPropertyOptional({ enum: ACCESS_TABS, default: 'paused' })
  @IsOptional()
  @IsIn(ACCESS_TABS)
  tab?: AccessTab;

  @ApiPropertyOptional({
    example: 'all',
    default: 'all',
    description: '"all" or the id of the candidate’s main exam ("gb-final-frca").',
  })
  @IsOptional()
  @Matches(EXAM_SLUG, { message: 'exam must be all or an exam id' })
  exam?: string;

  @ApiPropertyOptional({
    enum: ENDS_RANGES,
    default: 'any',
    description: 'The pause ends, or ended, within this many days of now.',
  })
  @IsOptional()
  @IsIn(ENDS_RANGES)
  ends?: EndsRange;
}

export class ActivityQueryDto extends FeedPageQueryDto {
  @ApiPropertyOptional({ enum: ACTIVITY_TABS, default: 'all' })
  @IsOptional()
  @IsIn(ACTIVITY_TABS)
  tab?: ActivityTab;

  @ApiPropertyOptional({
    example: 'all',
    default: 'all',
    description: '"all" or an administrator id.',
  })
  @IsOptional()
  @Matches(UUID_OR('all'), { message: 'admin must be all or an administrator id' })
  admin?: string;

  @ApiPropertyOptional({ enum: WHEN_RANGES, default: 'week' })
  @IsOptional()
  @IsIn(WHEN_RANGES)
  when?: WhenRange;
}

// ─── Changes ───────────────────────────────────────────────────────────────────────────────

export class FeedReasonDto {
  @ApiProperty({
    example: 'Shares answers to a live exam.',
    minLength: RULES.reasonMin,
    maxLength: RULES.reasonMax,
    description: 'Why. Shown in Activity and, where the person is told, to them.',
  })
  @Transform(trim)
  @IsString()
  @MinLength(RULES.reasonMin)
  @MaxLength(RULES.reasonMax)
  reason!: string;
}

/** Turning comments off and on doesn’t need a reason. */
export class FeedOptionalReasonDto {
  @ApiPropertyOptional({ example: '', maxLength: RULES.reasonMax })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.reasonMax)
  reason?: string;
}

/** Dismiss, rename, remove or restore a collection: always a reason; a title to rename. */
export class CollectionChangeDto extends FeedReasonDto {
  @ApiPropertyOptional({
    example: 'Revision notes',
    maxLength: FEED_COLLECTION_TITLE_MAX,
    description:
      'rename only, and needed there: the neutral name it gets. Spaces at either end are dropped.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(FEED_COLLECTION_TITLE_MAX)
  title?: string;
}

export class FeedDecisionDto extends FeedReasonDto {
  @ApiProperty({ enum: DECISION_KINDS, example: 'remove' })
  @IsIn(DECISION_KINDS)
  decision!: DecisionKind;

  @ApiProperty({
    example: true,
    description: 'Tell the author by email and in the app. Ignored for dismiss.',
  })
  @Transform(toBoolean)
  @IsBoolean()
  tellAuthor!: boolean;
}

export class PausePostingDto extends FeedReasonDto {
  @ApiProperty({ example: ID, description: 'The candidate.' })
  @IsUUID()
  personId!: string;

  @ApiProperty({ enum: RULES.pauseDays, example: 7 })
  @Type(() => Number)
  @IsIn(RULES.pauseDays)
  days!: PauseDays;
}

export class ChangePauseEndDto extends FeedReasonDto {
  @ApiProperty({
    example: '2026-12-29T09:00:00.000Z',
    description: 'When posting comes back. In the future and within a year.',
  })
  @IsISO8601({ strict: true })
  until!: string;
}

export class FeedCodeDto {
  @ApiProperty({ example: '482913', description: 'The 6-digit code emailed to you.' })
  @Matches(/^\d{6}$/, { message: 'code must be 6 digits' })
  code!: string;
}

export class ContentDetailQueryDto {
  @ApiPropertyOptional({
    enum: CONTENT_KINDS,
    description: 'The page it is opened from: a reel asked for as a post is not found.',
  })
  @IsOptional()
  @IsIn(CONTENT_KINDS)
  kind?: ContentKind;
}

export const CONTENT_ACTION_PARAMS = [
  'hide',
  'unhide',
  'remove',
  'restore',
  'comments-off',
  'comments-on',
] as const;
export const COMMENT_ACTION_PARAMS = ['remove', 'restore', 'dismiss'] as const;
export const PHOTO_ACTION_PARAMS = ['remove', 'restore', 'dismiss', 'ask-description'] as const;
export const COLLECTION_ACTION_PARAMS = ['dismiss', 'rename', 'remove', 'restore'] as const;
export type CollectionAction = (typeof COLLECTION_ACTION_PARAMS)[number];
export const STORY_ACTION_PARAMS = ['dismiss', 'remove', 'restore'] as const;
export type StoryAction = (typeof STORY_ACTION_PARAMS)[number];

/** Ids are checked by the services: a malformed one is not found. */
export class ContentActionParams {
  @IsString()
  @MaxLength(64)
  id!: string;

  @IsIn(CONTENT_ACTION_PARAMS)
  action!: (typeof CONTENT_ACTION_PARAMS)[number];
}

export class CommentActionParams {
  @IsString()
  @MaxLength(64)
  id!: string;

  @IsIn(COMMENT_ACTION_PARAMS)
  action!: (typeof COMMENT_ACTION_PARAMS)[number];
}

export class PhotoActionParams {
  @IsString()
  @MaxLength(64)
  id!: string;

  @IsIn(PHOTO_ACTION_PARAMS)
  action!: (typeof PHOTO_ACTION_PARAMS)[number];
}

export class CollectionActionParams {
  @IsString()
  @MaxLength(64)
  id!: string;

  @IsIn(COLLECTION_ACTION_PARAMS)
  action!: CollectionAction;
}

export class StoryActionParams {
  @IsString()
  @MaxLength(64)
  id!: string;

  @IsIn(STORY_ACTION_PARAMS)
  action!: StoryAction;
}
