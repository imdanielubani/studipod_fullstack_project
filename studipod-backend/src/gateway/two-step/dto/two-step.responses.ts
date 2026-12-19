import { ApiProperty } from '@nestjs/swagger';

// Swagger shapes of the two-step responses.

export class TwoStepStatusDoc {
  @ApiProperty({ example: true })
  enabled!: boolean;

  @ApiProperty({ format: 'date-time', nullable: true, example: '2026-12-19T10:15:00.000Z' })
  enabledAt!: string | null;

  @ApiProperty({ example: 9, description: 'Unused recovery codes (0 while off).' })
  recoveryCodesLeft!: number;
}

export class TwoStepSetupDoc {
  @ApiProperty({
    example: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
    description: 'Base32 key, for typing into the app by hand. Never shown again once set up.',
  })
  secret!: string;

  @ApiProperty({
    example:
      'otpauth://totp/StudiPod:amara.okafor%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=StudiPod&algorithm=SHA1&digits=6&period=30',
    description: 'The webapp draws this as a QR code for the authenticator app to scan.',
  })
  otpauthUri!: string;

  @ApiProperty({
    format: 'date-time',
    example: '2026-12-19T10:30:00.000Z',
    description: 'Confirm with a code before this (15 minutes).',
  })
  expiresAt!: string;
}

export class RecoveryCodesDoc {
  @ApiProperty({
    type: [String],
    example: ['k7m2q-x9p4t', 'a3h8w-r2n6v'],
    description: 'Ten single-use codes. Shown only now: StudiPod keeps only a hash of each.',
  })
  recoveryCodes!: string[];

  @ApiProperty({ format: 'date-time', example: '2026-12-19T10:15:00.000Z' })
  generatedAt!: string;
}

export class TwoStepEnabledDoc extends RecoveryCodesDoc {
  @ApiProperty({ format: 'date-time', example: '2026-12-19T10:15:00.000Z' })
  enabledAt!: string;
}

export class TwoStepChallengeDoc {
  @ApiProperty({ example: true, enum: [true] })
  twoStepRequired!: true;

  @ApiProperty({
    example: 'Q2hhbGxlbmdlVG9rZW4tZXhhbXBsZS0wMTIzNDU2Nzg5YWJj',
    description:
      'Send with a code to `POST /auth/two-step/verify`. Single use, 5 minutes. Keep it in memory only.',
  })
  challengeToken!: string;

  @ApiProperty({ format: 'date-time', example: '2026-12-19T10:20:00.000Z' })
  expiresAt!: string;
}
