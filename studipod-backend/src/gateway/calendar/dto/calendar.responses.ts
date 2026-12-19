import { ApiProperty } from '@nestjs/swagger';

// Swagger shapes of the calendar responses. Tokens are never returned.

export class CalendarConnectionDoc {
  @ApiProperty({ enum: ['google', 'microsoft'], example: 'google' })
  provider!: 'google' | 'microsoft';

  @ApiProperty({
    example: true,
    description:
      'False when this server has no OAuth client for the provider: the webapp shows Not available yet.',
  })
  available!: boolean;

  @ApiProperty({
    enum: ['not_connected', 'connected', 'broken'],
    example: 'connected',
    description:
      '`broken`: access was removed or expired; nothing is written until the candidate reconnects.',
  })
  status!: 'not_connected' | 'connected' | 'broken';

  @ApiProperty({ nullable: true, example: 'amara.okafor@gmail.com' })
  accountEmail!: string | null;

  @ApiProperty({ format: 'date-time', nullable: true, example: '2026-12-19T10:15:00.000Z' })
  connectedAt!: string | null;

  @ApiProperty({
    format: 'date-time',
    nullable: true,
    example: '2026-12-19T10:16:02.000Z',
    description: 'The last successful write to the calendar.',
  })
  lastSyncedAt!: string | null;

  @ApiProperty({ enum: ['revoked'], nullable: true, example: null })
  problem!: 'revoked' | null;
}

export class CalendarConnectStartDoc {
  @ApiProperty({
    example:
      'https://accounts.google.com/o/oauth2/v2/auth?client_id=…&scope=openid%20email%20https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fcalendar.events&code_challenge=…&state=…',
    description: 'Open it in the same tab. It works once, for 10 minutes, in this browser.',
  })
  authorizeUrl!: string;

  @ApiProperty({ format: 'date-time', example: '2026-12-19T10:25:00.000Z' })
  expiresAt!: string;
}
