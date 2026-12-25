import { ApiProperty } from '@nestjs/swagger';
import {
  DATE_FORMATS,
  LANGUAGES,
  TIME_FORMATS,
  WEEK_STARTS,
} from '../account-preferences.constants';

// Swagger shape of Settings › Language & region (GET and PATCH /account/preferences).

export class CookieChoicesDoc {
  @ApiProperty({ example: true }) preferences!: boolean;
  @ApiProperty({ example: false }) analytics!: boolean;
}

export class AccountPreferencesDoc {
  @ApiProperty({ enum: LANGUAGES, example: 'en-GB' })
  language!: string;

  @ApiProperty({ enum: TIME_FORMATS, example: '12h', description: 'Default `12h`.' })
  timeFormat!: string;

  @ApiProperty({
    enum: DATE_FORMATS,
    example: 'weekday',
    description:
      'Default `weekday` (Thu 26 Nov 2026); `numeric` is 26/11/2026 and `iso` 2026-11-26.',
  })
  dateFormat!: string;

  @ApiProperty({ enum: WEEK_STARTS, example: 'monday', description: 'Default `monday`.' })
  weekStart!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'America/New_York',
    description: "Calendar's second timezone (an IANA name); null for none. Default null.",
  })
  secondTimeZone!: string | null;

  @ApiProperty({
    format: 'date-time',
    example: '2026-12-19T10:15:00.000Z',
    nullable: true,
    type: String,
    description: 'When any choice was last saved; null while the account uses the defaults.',
  })
  updatedAt!: string | null;

  @ApiProperty({
    type: CookieChoicesDoc,
    nullable: true,
    description:
      'Cookie choices; null until the candidate makes one (the webapp then shows its banner). Strictly necessary cookies are always on and not listed.',
  })
  cookies!: CookieChoicesDoc | null;

  @ApiProperty({
    format: 'date-time',
    example: '2026-12-19T10:15:00.000Z',
    nullable: true,
    type: String,
    description: 'When the cookie choices were last saved.',
  })
  consentUpdatedAt!: string | null;
}
