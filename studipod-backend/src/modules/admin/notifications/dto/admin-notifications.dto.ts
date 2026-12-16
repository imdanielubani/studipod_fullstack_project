import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsISO8601,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  Matches,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_RULES as RULES,
  type NotificationChannel,
} from '../../../notifications/notifications.constants';

class PageQueryDto {
  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({
    example: 20,
    default: RULES.adminDefaultPageSize,
    maximum: RULES.adminMaxPageSize,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(RULES.adminMaxPageSize)
  pageSize?: number;

  @ApiPropertyOptional({ example: 'session', maxLength: RULES.searchMaxLength })
  @IsOptional()
  @IsString()
  @MaxLength(RULES.searchMaxLength)
  search?: string;
}

export class TemplatesQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: NOTIFICATION_CHANNELS, description: 'Leave out for every channel.' })
  @IsOptional()
  @IsIn(NOTIFICATION_CHANNELS)
  channel?: NotificationChannel;
}

export class DeliveriesQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: ['all', 'failed'], default: 'all' })
  @IsOptional()
  @IsIn(['all', 'failed'])
  status?: 'all' | 'failed';

  @ApiPropertyOptional({ enum: NOTIFICATION_CHANNELS })
  @IsOptional()
  @IsIn(NOTIFICATION_CHANNELS)
  channel?: NotificationChannel;
}

export class ReasonDto {
  @ApiProperty({
    example: 'Clearer wording after feedback from candidates.',
    minLength: RULES.reasonMin,
    maxLength: RULES.reasonMax,
  })
  @IsString()
  @MinLength(RULES.reasonMin)
  @MaxLength(RULES.reasonMax)
  reason!: string;
}

export class OptionalReasonDto {
  @ApiPropertyOptional({ example: 'Turned back on after the fix.', maxLength: RULES.reasonMax })
  @IsOptional()
  @IsString()
  @MinLength(RULES.reasonMin)
  @MaxLength(RULES.reasonMax)
  reason?: string;
}

export class PublishTemplateDto extends ReasonDto {
  @ApiProperty({
    example: '{{partnerName}} accepted your session',
    description:
      'Fields are written {{partnerName}} (or {partner name}). Push titles up to 50 characters, in-app up to 60.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title!: string;

  @ApiProperty({
    example: '{{sessionTitle}} is booked for {{sessionTime}}.',
    description: 'Push bodies up to 120 characters, in-app up to 140.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(400)
  body!: string;
}

export class UpdateReminderRuleDto {
  @ApiProperty({
    example: { firstBefore: '24h', secondBefore: '1h' },
    description:
      'session: firstBefore (48h, 24h, 12h, 6h), secondBefore (2h, 1h, 30m or null, after the first), roomOpen, missedSession, ignoreQuietHours, rateSession (“Rate your session” 15 minutes after a completed session). inactivity: comeBack, comeBackAfterDays (3 to 90), examDays. billing: renewalReminder, renewalBeforeDays (1 to 30), paymentFailed. setup: finishSetup, finishSetupFirstHours (12 to 72), finishSetupSecondDays (2 to 14, later than the first), examCountdown, availabilityNudge, availabilityFirstDays (1 to 14), availabilitySecondDays (2 to 30, later than the first), sendAtHour (7 to 12, local time). digests: newPeople, newPeopleEmail, newExams, newExamsPush, weeklySummary, weeklySummaryPush. Fields left out keep their value.',
  })
  @IsObject()
  settings!: Record<string, unknown>;

  @ApiPropertyOptional({
    example: 'Fewer reminders the night before.',
    description: 'Required for the session rule.',
    maxLength: RULES.reasonMax,
  })
  @IsOptional()
  @IsString()
  @MinLength(RULES.reasonMin)
  @MaxLength(RULES.reasonMax)
  reason?: string;
}

export class AnnouncementsQueryDto {
  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({
    example: 20,
    default: RULES.adminDefaultPageSize,
    maximum: RULES.adminMaxPageSize,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(RULES.adminMaxPageSize)
  pageSize?: number;
}

const AUDIENCE_MAX = RULES.announcementAudienceMaxItems;

/** "GB,IE" or repeated parameters, as a list. */
const list = ({ value }: TransformFnParams): unknown => {
  const values: unknown[] = Array.isArray(value) ? value : [value];
  return values
    .flatMap((item) => (typeof item === 'string' ? item.split(',') : [item]))
    .map((item) => (typeof item === 'string' ? item.trim() : item))
    .filter((item) => item !== '' && item !== undefined);
};
const flag = ({ value }: TransformFnParams): unknown =>
  value === 'true' ? true : value === 'false' ? false : value;

/** Who an announcement goes to. Leave everything out for every active candidate. */
export class AnnouncementAudienceDto {
  @ApiPropertyOptional({
    type: [String],
    example: ['GB'],
    maxItems: AUDIENCE_MAX,
    description: 'Home countries (ISO codes from the catalogue); any of them. Empty: any country.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(AUDIENCE_MAX)
  @IsString({ each: true })
  @MaxLength(2, { each: true })
  countries?: string[];

  @ApiPropertyOptional({
    type: [String],
    example: ['0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e'],
    maxItems: AUDIENCE_MAX,
    description:
      'Exam ids from the catalogue; candidates with any of them in their onboarding answers. Empty: any exam.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(AUDIENCE_MAX)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  exams?: string[];

  @ApiPropertyOptional({
    example: false,
    default: false,
    description: 'Only candidates who verified their email address.',
  })
  @IsOptional()
  @IsBoolean()
  verifiedOnly?: boolean;
}

/** GET …/announcements/audience-count: the same filter as query parameters. */
export class AudienceCountQueryDto {
  @ApiPropertyOptional({
    type: String,
    example: 'GB,IE',
    description: 'Comma-separated home country codes (or the parameter repeated).',
  })
  @IsOptional()
  @Transform(list)
  @IsArray()
  @ArrayMaxSize(AUDIENCE_MAX)
  @IsString({ each: true })
  @MaxLength(2, { each: true })
  countries?: string[];

  @ApiPropertyOptional({
    type: String,
    example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e',
    description: 'Comma-separated exam ids (or the parameter repeated).',
  })
  @IsOptional()
  @Transform(list)
  @IsArray()
  @ArrayMaxSize(AUDIENCE_MAX)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  exams?: string[];

  @ApiPropertyOptional({ example: false, description: 'true: only verified email addresses.' })
  @IsOptional()
  @Transform(flag)
  @IsBoolean()
  verifiedOnly?: boolean;
}

/** Push limits, so the lock screen shows every word. */
export class CreateAnnouncementDto {
  @ApiProperty({ example: 'New: study groups', maxLength: RULES.announcementTitleMax })
  @IsString()
  @Matches(/\S/, { message: 'title must not be empty' })
  @MaxLength(RULES.announcementTitleMax)
  title!: string;

  @ApiProperty({
    example: 'Create a study group for your exam and invite your partners.',
    maxLength: RULES.announcementBodyMax,
  })
  @IsString()
  @Matches(/\S/, { message: 'body must not be empty' })
  @MaxLength(RULES.announcementBodyMax)
  body!: string;

  @ApiProperty({ example: true, description: 'Also send a push notification.' })
  @IsBoolean()
  push!: boolean;

  @ApiProperty({ example: false, description: 'Also send an email.' })
  @IsBoolean()
  email!: boolean;

  @ApiPropertyOptional({
    type: AnnouncementAudienceDto,
    description: 'Who gets it. Left out: every active candidate.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => AnnouncementAudienceDto)
  audience?: AnnouncementAudienceDto;

  @ApiPropertyOptional({
    type: String,
    example: '2026-12-18T09:30:00.000Z',
    description:
      'Send at this time (UTC, ISO 8601) instead of straight away: at least 10 minutes and at most 30 days ahead. Left out: send once the code is confirmed.',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  scheduledAt?: string;
}

export class AnnouncementCodeDto {
  @ApiProperty({ example: '123456', description: 'The 6-digit code emailed to the administrator.' })
  @IsString()
  @Matches(/^\d{6}$/)
  code!: string;
}
