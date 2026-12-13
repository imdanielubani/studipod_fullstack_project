import { ApiProperty } from '@nestjs/swagger';
import { STEP_IDS } from '../../onboarding/onboarding.constants';

// Swagger shapes of the webapp Home response.

const PROFILE_ITEMS = [...STEP_IDS, 'photo'] as const;

class HomeWeekDoc {
  @ApiProperty({ example: '2026-12-07T00:00:00.000Z', description: 'Monday 00:00, local time.' })
  startsAt!: string;
  @ApiProperty({ example: '2026-12-14T00:00:00.000Z', description: 'The next Monday 00:00.' })
  endsAt!: string;
  @ApiProperty({
    example: 'Europe/London',
    description: 'The candidate’s time zone from onboarding, or UTC when they have none.',
  })
  timeZone!: string;
}

class HomeProfileDoc {
  @ApiProperty({
    example: 90,
    minimum: 0,
    maximum: 100,
    description: 'The same figure as `GET /onboarding` `completion`.',
  })
  completion!: number;

  @ApiProperty({
    enum: PROFILE_ITEMS,
    isArray: true,
    example: ['photo'],
    description:
      'What would raise completion: unanswered or skipped onboarding steps in step order, then `photo`. Empty at 100%.',
  })
  missing!: string[];
}

export class HomeDoc {
  @ApiProperty({ type: HomeWeekDoc })
  week!: HomeWeekDoc;

  @ApiProperty({
    example: 3,
    description:
      'Sessions the candidate is booked into (confirmed or completed, seat accepted and not left) starting this week. Cancelled, declined, expired and no-show sessions are left out.',
  })
  sessionsThisWeek!: number;

  @ApiProperty({
    example: 90,
    description:
      'Minutes of this week’s booked sessions that have ended, except those the candidate was marked as not joining (unless reversed).',
  })
  practiceMinutesThisWeek!: number;

  @ApiProperty({ type: HomeProfileDoc })
  profile!: HomeProfileDoc;
}
