import { ApiProperty } from '@nestjs/swagger';

// OpenAPI models for the `data` of each admin authentication response.
// They describe the shapes returned by the services; they are not instantiated.

export class SignInChallengeDoc {
  @ApiProperty({ example: '01a23106-21fb-747e-aada-684a55c49981' })
  challengeId!: string;

  @ApiProperty({ example: 'd••••@studipod.com', description: 'Where the code was sent.' })
  maskedEmail!: string;

  @ApiProperty({
    format: 'date-time',
    example: '2026-12-01T10:18:00.000Z',
    description: '10 minutes.',
  })
  codeExpiresAt!: string;

  @ApiProperty({
    format: 'date-time',
    example: '2026-12-01T10:08:45.000Z',
    description: '45 seconds.',
  })
  resendAvailableAt!: string;
}

export class CodeResentDoc {
  @ApiProperty({ format: 'date-time', example: '2026-12-01T10:19:00.000Z' })
  codeExpiresAt!: string;

  @ApiProperty({ format: 'date-time', example: '2026-12-01T10:09:45.000Z' })
  resendAvailableAt!: string;
}

export class AdministratorDoc {
  @ApiProperty({ example: '01a23106-0cd9-7027-9cf7-7790c2bceec4', format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'daniel.ubani@studipod.com' })
  email!: string;

  @ApiProperty({ example: 'Daniel' })
  firstName!: string;

  @ApiProperty({ example: 'Ubani' })
  lastName!: string;

  @ApiProperty({
    type: String,
    format: 'uri',
    nullable: true,
    example: null,
    description: 'Profile photo URL (square WebP), or null to show initials.',
  })
  photoUrl!: string | null;

  @ApiProperty({ example: ['super-admin'], type: [String] })
  roles!: string[];

  @ApiProperty({
    example: ['dashboard.view', 'users.view'],
    type: [String],
    description: 'Effective "<area>.<action>" permissions resolved from the roles.',
  })
  permissions!: string[];
}

export class SignInEventDoc {
  @ApiProperty({ format: 'date-time', example: '2026-12-01T10:08:14.000Z' })
  at!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Lagos, NG',
    description: 'From Cloudflare location headers; null when unknown.',
  })
  location!: string | null;
}

export class AdminSessionDoc {
  @ApiProperty({
    example: 'eyJhbGciOiJIUzUxMiIsInR5cCI6IkpXVCJ9.eyJzaWQiOiIwMWEy…',
    description: 'Send as `Authorization: Bearer …`. Keep it in memory only.',
  })
  accessToken!: string;

  @ApiProperty({
    format: 'date-time',
    example: '2026-12-01T10:18:14.000Z',
    description: '10 minutes.',
  })
  accessTokenExpiresAt!: string;

  @ApiProperty({ type: AdministratorDoc })
  administrator!: AdministratorDoc;

  @ApiProperty({
    type: SignInEventDoc,
    nullable: true,
    description: 'When and where this session signed in.',
  })
  currentSignIn!: SignInEventDoc | null;

  @ApiProperty({
    type: SignInEventDoc,
    nullable: true,
    description: 'The previous sign-in, if any.',
  })
  lastSignIn!: SignInEventDoc | null;
}

export class ResetTokenInfoDoc {
  @ApiProperty({
    example: 'daniel.ubani@studipod.com',
    description: 'The account the link belongs to.',
  })
  email!: string;
}
