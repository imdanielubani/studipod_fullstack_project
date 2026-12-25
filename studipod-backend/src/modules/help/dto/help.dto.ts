import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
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
import { HELP_ICONS, HELP_RULES as RULES, SLUG_PATTERN } from '../help.constants';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const SLUG_HELP = 'Lowercase letters, numbers and single hyphens, for example "cancel-reschedule".';

// ---------------------------------------------------------------------------------------
// Public
// ---------------------------------------------------------------------------------------

export class HelpSearchQueryDto {
  @ApiProperty({
    example: 'cancel a session',
    minLength: RULES.searchMinLength,
    maxLength: RULES.searchMaxLength,
  })
  @Transform(trim)
  @IsString()
  @MinLength(RULES.searchMinLength)
  @MaxLength(RULES.searchMaxLength)
  q!: string;

  @ApiPropertyOptional({
    example: RULES.searchDefaultLimit,
    default: RULES.searchDefaultLimit,
    maximum: RULES.searchMaxLimit,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(RULES.searchMaxLimit)
  limit?: number;
}

// ---------------------------------------------------------------------------------------
// Topics
// ---------------------------------------------------------------------------------------

export class CreateHelpTopicDto {
  @ApiProperty({ example: 'Study groups', maxLength: RULES.topicTitleMax })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(RULES.topicTitleMax)
  title!: string;

  @ApiPropertyOptional({
    example: 'Joining, leaving and running a group.',
    maxLength: RULES.topicDescriptionMax,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.topicDescriptionMax)
  description?: string;

  @ApiProperty({ enum: HELP_ICONS, example: 'groups' })
  @IsIn(HELP_ICONS)
  icon!: string;

  @ApiPropertyOptional({
    example: 'study-groups',
    description: `The topic's address, /help/topics/<key>. Made from the title when left out; never changes. ${SLUG_HELP}`,
    maxLength: RULES.keyMax,
  })
  @IsOptional()
  @IsString()
  @MaxLength(RULES.keyMax)
  @Matches(SLUG_PATTERN)
  key?: string;
}

export class UpdateHelpTopicDto {
  @ApiPropertyOptional({ example: 'Study groups', maxLength: RULES.topicTitleMax })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(RULES.topicTitleMax)
  title?: string;

  @ApiPropertyOptional({ example: 'Joining, leaving and running a group.' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.topicDescriptionMax)
  description?: string;

  @ApiPropertyOptional({ enum: HELP_ICONS, example: 'groups' })
  @IsOptional()
  @IsIn(HELP_ICONS)
  icon?: string;

  @ApiPropertyOptional({
    example: false,
    description: 'Hidden topics, and every article in them, are not shown to candidates.',
  })
  @IsOptional()
  @IsBoolean()
  visible?: boolean;
}

export class ReorderDto {
  @ApiProperty({
    type: [String],
    example: ['0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e'],
    description: 'Every id of the list, in the new order (no more, no fewer).',
  })
  @IsArray()
  @ArrayMaxSize(RULES.maxArticlesPerTopic)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  ids!: string[];
}

// ---------------------------------------------------------------------------------------
// Articles
// ---------------------------------------------------------------------------------------

export class CreateHelpArticleDto {
  @ApiProperty({ example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' })
  @IsUUID('all')
  topicId!: string;

  @ApiProperty({ example: 'Leave a study group', maxLength: RULES.articleTitleMax })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(RULES.articleTitleMax)
  title!: string;

  @ApiPropertyOptional({ example: 'From the group’s menu…', maxLength: RULES.summaryMax })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.summaryMax)
  summary?: string;

  @ApiPropertyOptional({
    example: '## Leave a group\n\nOpen the group and choose **Leave**.',
    description: `Markdown. At most ${RULES.bodyMaxBytes} bytes (UTF-8).`,
  })
  @IsOptional()
  @IsString()
  body?: string;

  @ApiPropertyOptional({
    example: 'leave-a-group',
    description: `The article's address, /help/articles/<slug>. Made from the title when left out. ${SLUG_HELP}`,
    maxLength: RULES.slugMax,
  })
  @IsOptional()
  @IsString()
  @MaxLength(RULES.slugMax)
  @Matches(SLUG_PATTERN)
  slug?: string;
}

export class UpdateHelpArticleDto {
  @ApiPropertyOptional({
    example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e',
    description: 'Moves the article to the end of this topic. Candidates see the move at once.',
  })
  @IsOptional()
  @IsUUID('all')
  topicId?: string;

  @ApiPropertyOptional({
    example: 'leave-a-group',
    description: `A new address. Old links stop working. ${SLUG_HELP}`,
  })
  @IsOptional()
  @IsString()
  @MaxLength(RULES.slugMax)
  @Matches(SLUG_PATTERN)
  slug?: string;

  @ApiPropertyOptional({
    example: true,
    description: 'Shown under its topic on the Help page (otherwise found by search and links).',
  })
  @IsOptional()
  @IsBoolean()
  isListed?: boolean;

  @ApiPropertyOptional({
    type: [String],
    example: ['cancel-reschedule'],
    description: `Slugs of up to ${RULES.relatedMax} related articles, in order.`,
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(RULES.relatedMax)
  @ArrayUnique()
  @IsString({ each: true })
  @Matches(SLUG_PATTERN, { each: true })
  related?: string[];
}

export class SaveHelpDraftDto {
  @ApiProperty({ example: 'Leave a study group', maxLength: RULES.articleTitleMax })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(RULES.articleTitleMax)
  title!: string;

  @ApiProperty({ example: 'From the group’s menu…', maxLength: RULES.summaryMax })
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.summaryMax)
  summary!: string;

  @ApiProperty({
    example: '## Leave a group\n\nOpen the group and choose **Leave**.',
    description: `Markdown: headings (##, ###), paragraphs, lists, links and **bold** or _italic_. Raw HTML is shown as text. At most ${RULES.bodyMaxBytes} bytes (UTF-8).`,
  })
  @IsString()
  body!: string;

  @ApiPropertyOptional({
    example: 4,
    description:
      'The draft revision you started from. When someone else saved since, the save is refused (409).',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  revision?: number;
}

export class HelpRevisionDto {
  @ApiPropertyOptional({ example: 5, description: 'The draft revision you reviewed.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  revision?: number;
}

export class HelpVersionsQueryDto {
  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(RULES.maxPage)
  page?: number;

  @ApiPropertyOptional({ example: RULES.pageSize, default: RULES.pageSize })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(RULES.maxPageSize)
  pageSize?: number;
}

// ---------------------------------------------------------------------------------------
// Was this helpful?
// ---------------------------------------------------------------------------------------

export class HelpFeedbackDto {
  @ApiProperty({ example: false, description: 'True for "Yes", false for "No".' })
  @IsBoolean()
  helpful!: boolean;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'It doesn’t say what happens to my booking.',
    maxLength: RULES.feedbackCommentMax,
    description: 'Only kept with a "No"; ignored with a "Yes". Blank means no comment.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.feedbackCommentMax)
  comment?: string | null;
}

export class HelpFeedbackQueryDto {
  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(RULES.maxPage)
  page?: number;

  @ApiPropertyOptional({ example: RULES.feedbackPageSize, default: RULES.feedbackPageSize })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(RULES.maxPageSize)
  pageSize?: number;
}
