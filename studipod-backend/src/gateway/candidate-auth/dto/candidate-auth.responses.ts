import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PLANS } from '../../../modules/users/account-plan';

// Swagger shapes of the candidate authentication responses (the webapp's `Session`).

export class CandidateDoc {
  @ApiProperty({ format: 'uuid', example: '019a7c1e-5b2d-7c40-9a1e-2f3b4c5d6e7f' })
  id!: string;

  @ApiProperty({ format: 'email', example: 'amara.okafor@example.com' })
  email!: string;

  @ApiProperty({ example: 'Amara' })
  firstName!: string;

  @ApiProperty({ example: 'Okafor' })
  lastName!: string;

  @ApiProperty({
    example: true,
    description:
      'False until the emailed code is confirmed. Unverified candidates can browse but not book or message.',
  })
  emailVerified!: boolean;

  @ApiProperty({
    example: false,
    description:
      'Profile set-up is done. Until it is, the webapp sends the candidate to onboarding.',
  })
  onboardingCompleted!: boolean;

  @ApiProperty({
    example: false,
    description:
      'The Home welcome and tour were seen on any device. While false, Home shows them once; see `POST /onboarding/home-intro/seen`.',
  })
  homeIntroSeen!: boolean;

  @ApiProperty({
    enum: PLANS,
    example: 'free',
    description:
      'The candidate’s plan. Everyone starts on Free; StudiPod sets Plus (billing comes later). Creating a study group needs Plus.',
  })
  plan!: string;
}

export class CandidateSessionDoc {
  @ApiProperty({
    example: 'eyJhbGciOiJIUzUxMiIsInR5cCI6IkpXVCJ9.eyJzaWQiOiIwMWEy…',
    description: 'Send as `Authorization: Bearer …`. Keep it in memory only.',
  })
  accessToken!: string;

  @ApiProperty({
    format: 'date-time',
    example: '2026-12-02T10:15:00.000Z',
    description: '15 minutes after issue.',
  })
  accessTokenExpiresAt!: string;

  @ApiProperty({ type: CandidateDoc })
  candidate!: CandidateDoc;

  @ApiPropertyOptional({
    enum: [true],
    description:
      'Only on log-in: present when this log-in reopened an account that was closed after an approved deactivation request (within its 30 days). The webapp shows “Welcome back”.',
  })
  accountRestored?: true;
}

export class CandidateVerificationChallengeDoc {
  @ApiProperty({
    format: 'date-time',
    example: '2026-12-02T10:16:00.000Z',
    description: 'When "Resend code" is allowed again (60 seconds after each send).',
  })
  resendAvailableAt!: string;
}

export class CandidateResetTokenInfoDoc {
  @ApiProperty({
    format: 'email',
    example: 'amara.okafor@example.com',
    description: 'The account the link resets, shown on the Reset password screen.',
  })
  email!: string;
}
