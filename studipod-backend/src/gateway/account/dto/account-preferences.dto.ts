import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString, IsTimeZone, MaxLength } from 'class-validator';
import {
  CONSENT_SOURCES,
  type ConsentSourceName,
  DATE_FORMATS,
  LANGUAGES,
  TIME_FORMATS,
  TIME_ZONE_MAX_LENGTH,
  WEEK_STARTS,
  type DateFormat,
  type Language,
  type TimeFormat,
  type WeekStart,
} from '../account-preferences.constants';

// Request body of PATCH /api/v1/account/preferences. Unknown properties are rejected by the
// global ValidationPipe.

export class UpdateAccountPreferencesDto {
  @ApiPropertyOptional({
    enum: LANGUAGES,
    example: 'en-GB',
    description: 'App language. Only English (UK) for now.',
  })
  @IsOptional()
  @IsIn(LANGUAGES)
  language?: Language;

  @ApiPropertyOptional({
    enum: TIME_FORMATS,
    example: '24h',
    description: '12-hour ("7:00 PM") or 24-hour ("19:00") times.',
  })
  @IsOptional()
  @IsIn(TIME_FORMATS)
  timeFormat?: TimeFormat;

  @ApiPropertyOptional({
    enum: DATE_FORMATS,
    example: 'numeric',
    description: '`weekday` (Thu 26 Nov 2026), `numeric` (26/11/2026) or `iso` (2026-11-26).',
  })
  @IsOptional()
  @IsIn(DATE_FORMATS)
  dateFormat?: DateFormat;

  @ApiPropertyOptional({
    enum: WEEK_STARTS,
    example: 'sunday',
    description: 'The first day of calendar weeks and month grids.',
  })
  @IsOptional()
  @IsIn(WEEK_STARTS)
  weekStart?: WeekStart;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: TIME_ZONE_MAX_LENGTH,
    example: 'America/New_York',
    description:
      "Calendar's second timezone, shown beside your own in Week and Day: an IANA name. `null` shows none.",
  })
  @IsOptional()
  @IsString()
  @MaxLength(TIME_ZONE_MAX_LENGTH)
  @IsTimeZone()
  secondTimeZone?: string | null;
}

// Request body of PUT /api/v1/account/preferences/consent.

export class SaveConsentDto {
  @ApiProperty({
    example: true,
    description: 'Preference cookies: remember choices like the language and filters.',
  })
  @IsBoolean()
  preferences!: boolean;

  @ApiProperty({ example: false, description: 'Analytics cookies: how StudiPod is used. No ads.' })
  @IsBoolean()
  analytics!: boolean;

  @ApiProperty({
    enum: CONSENT_SOURCES,
    example: 'settings',
    description:
      'Where the choice was made: `banner`, `settings` (Cookie settings or Privacy › analytics), or `sign-in` (a choice made on this device before logging in, saved to an account that had none).',
  })
  @IsIn(CONSENT_SOURCES)
  source!: ConsentSourceName;
}
