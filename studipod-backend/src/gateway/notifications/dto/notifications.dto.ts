import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsISO8601,
  IsInt,
  IsObject,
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
  GROUP_DIGESTS,
  REMINDER_SLOTS,
  type GroupDigest,
} from '../../../modules/notifications/notification-choices';
import {
  NOTIFICATION_GROUPS,
  NOTIFICATION_RULES as RULES,
  type NotificationGroup,
} from '../../../modules/notifications/notifications.constants';

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/dXJsLXNhZmUtYmFzZTY0';

export class NotificationsQueryDto {
  @ApiPropertyOptional({ example: ID, description: 'The last id of the previous page.' })
  @IsOptional()
  @IsUUID()
  cursor?: string;

  @ApiPropertyOptional({ example: 20, default: RULES.defaultPageSize, maximum: RULES.maxPageSize })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(RULES.maxPageSize)
  limit?: number;
}

export class ClearNotificationsQueryDto {
  @ApiPropertyOptional({
    example: '2026-12-16T09:30:00.000Z',
    description:
      'Delete only notifications created at or before this time (the newest one shown). Leave out to delete all.',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  upTo?: string;
}

export class ReadNotificationsDto {
  @ApiPropertyOptional({
    type: [String],
    example: [ID],
    description: 'Leave out to mark every notification read.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(RULES.maxReadIds)
  @IsUUID('all', { each: true })
  ids?: string[];
}

export class GroupPreferenceDto {
  @ApiProperty({ enum: NOTIFICATION_GROUPS, example: 'messages' })
  @IsIn(NOTIFICATION_GROUPS)
  group!: NotificationGroup;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  email?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  push?: boolean;
}

export class QuietHoursDto {
  @ApiProperty({ example: '22:00', description: 'HH:mm in the profile’s time zone.' })
  @IsString()
  @Matches(HH_MM)
  start!: string;

  @ApiProperty({ example: '07:00' })
  @IsString()
  @Matches(HH_MM)
  end!: string;
}

export class UpdatePreferencesDto {
  @ApiPropertyOptional({ type: [GroupPreferenceDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(NOTIFICATION_GROUPS.length)
  @ValidateNested({ each: true })
  @Type(() => GroupPreferenceDto)
  groups?: GroupPreferenceDto[];

  @ApiPropertyOptional({
    type: QuietHoursDto,
    nullable: true,
    description: 'null turns quiet hours off.',
  })
  @ValidateIf((_object, value) => value !== undefined && value !== null)
  @IsObject()
  @ValidateNested()
  @Type(() => QuietHoursDto)
  quietHours?: QuietHoursDto | null;

  @ApiPropertyOptional({
    type: [Number],
    example: [1440, 10],
    description:
      'Minutes before a booked session to get a reminder, each one of `availableReminderTimes`. An empty list turns session reminders off.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(REMINDER_SLOTS.length)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  reminderTimes?: number[];

  @ApiPropertyOptional({
    enum: GROUP_DIGESTS,
    example: 'daily',
    description:
      'Study group update emails: `instant` (one by one), `daily` (08:00 in the profile’s time zone) or `weekly` (Monday 08:00).',
  })
  @IsOptional()
  @IsIn(GROUP_DIGESTS)
  groupDigest?: GroupDigest;
}

export class PushKeysDto {
  @ApiProperty({
    example:
      'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
  })
  @IsString()
  @MaxLength(200)
  p256dh!: string;

  @ApiProperty({ example: 'tBHItJI5svbpez7KI4CCXg' })
  @IsString()
  @MaxLength(100)
  auth!: string;
}

export class PushSubscriptionDto {
  @ApiProperty({ example: ENDPOINT, description: 'From PushSubscription.toJSON() in the browser.' })
  @IsString()
  @MaxLength(1000)
  @Matches(/^https:\/\/\S+$/)
  endpoint!: string;

  @ApiProperty({ type: PushKeysDto })
  @IsObject()
  @ValidateNested()
  @Type(() => PushKeysDto)
  keys!: PushKeysDto;
}

export class RemovePushSubscriptionDto {
  @ApiProperty({ example: ENDPOINT })
  @IsString()
  @MaxLength(1000)
  endpoint!: string;
}

export class TestPushDto {
  @ApiPropertyOptional({
    example: ENDPOINT,
    description: 'This browser’s subscription. Leave out to send to every browser of the account.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  endpoint?: string;
}
