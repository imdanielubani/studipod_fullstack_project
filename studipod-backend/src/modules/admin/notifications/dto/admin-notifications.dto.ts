import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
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
      'session: firstBefore (48h, 24h, 12h, 6h), secondBefore (2h, 1h, 30m or null, after the first), roomOpen, missedSession, ignoreQuietHours. inactivity: comeBack, comeBackAfterDays (3 to 90), examDays. billing: renewalReminder, renewalBeforeDays (1 to 30), paymentFailed. Fields left out keep their value.',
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
}

export class AnnouncementCodeDto {
  @ApiProperty({ example: '123456', description: 'The 6-digit code emailed to the administrator.' })
  @IsString()
  @Matches(/^\d{6}$/)
  code!: string;
}
