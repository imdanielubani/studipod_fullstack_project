import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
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
  Max,
  MaxLength,
  Min,
  ValidateBy,
  ValidateIf,
  ValidateNested,
  type ValidationOptions,
} from 'class-validator';
import {
  FEEDBACK_REPORT_REASONS,
  FEEDBACK_RULES as RULES,
  FEEDBACK_TAGS,
  HTML_TAG,
  type FeedbackReportReason,
  type FeedbackTag,
} from '../../../modules/feedback/feedback.constants';

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : value;

/** Plain text only: anything that looks like an HTML tag is refused. */
function NoHtml(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'noHtml',
      validator: {
        validate: (value: unknown) => typeof value !== 'string' || !HTML_TAG.test(value),
        defaultMessage: () => 'Write plain text, without HTML.',
      },
    },
    options,
  );
}

/** "Report a problem": filed into Moderation like a report from Find partners. */
export class FeedbackReportDto {
  @ApiProperty({
    example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e',
    description: 'Someone else who took part in the session.',
  })
  @IsUUID()
  userId!: string;

  @ApiProperty({ enum: FEEDBACK_REPORT_REASONS })
  @IsIn(FEEDBACK_REPORT_REASONS)
  reason!: FeedbackReportReason;

  @ApiPropertyOptional({
    example: 'They were rude when I asked a question.',
    maxLength: RULES.reportDetailsMax,
    nullable: true,
    description: 'Plain text. Goes to the StudiPod team only.',
  })
  @IsOptional()
  @ValidateIf((_o, value) => value !== null)
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.reportDetailsMax)
  @NoHtml()
  details?: string | null;
}

/** Give or change feedback on a session. Every field is sent each time. */
export class FeedbackDto {
  @ApiProperty({ example: 4, minimum: RULES.ratingMin, maximum: RULES.ratingMax })
  @IsInt()
  @Min(RULES.ratingMin)
  @Max(RULES.ratingMax)
  rating!: number;

  @ApiPropertyOptional({
    enum: FEEDBACK_TAGS,
    isArray: true,
    maxItems: RULES.maxTags,
    example: ['wellPrepared', 'goodQuestions'],
    description: 'At most 5, each once. Left out = none.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(RULES.maxTags)
  @ArrayUnique()
  @IsIn(FEEDBACK_TAGS, { each: true })
  tags?: FeedbackTag[];

  @ApiPropertyOptional({
    example: 'Really useful run through the drug doses.',
    maxLength: RULES.commentMax,
    nullable: true,
    description:
      'Private to StudiPod: the other participants never see it. Plain text, no HTML. Empty or null = none.',
  })
  @IsOptional()
  @ValidateIf((_o, value) => value !== null)
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.commentMax)
  @NoHtml()
  comment?: string | null;

  @ApiPropertyOptional({
    type: Boolean,
    nullable: true,
    example: true,
    description: '“Would you study with them again?” Null or left out = skipped.',
  })
  @IsOptional()
  @ValidateIf((_o, value) => value !== null)
  @IsBoolean()
  studyAgain?: boolean | null;

  @ApiPropertyOptional({
    type: FeedbackReportDto,
    description: 'Report a problem with someone in the session. Once per feedback.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => FeedbackReportDto)
  report?: FeedbackReportDto;
}
