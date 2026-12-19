import { ApiProperty } from '@nestjs/swagger';
import { CandidateDoc } from '../../candidate-auth/dto/candidate-auth.responses';

// Swagger shapes of the account settings responses.

export class PendingEmailDoc {
  @ApiProperty({ format: 'email', example: 'amara.okafor@gmail.com' })
  email!: string;

  @ApiProperty({ format: 'date-time', example: '2026-12-15T10:15:00.000Z' })
  sentAt!: string;

  @ApiProperty({
    format: 'date-time',
    example: '2026-12-16T10:15:00.000Z',
    description: 'The link stops working then (24 hours after it was sent).',
  })
  expiresAt!: string;

  @ApiProperty({
    format: 'date-time',
    example: '2026-12-15T10:16:00.000Z',
    description: 'When Resend works again (60 seconds after each link).',
  })
  resendAvailableAt!: string;
}

export class AccountDoc {
  @ApiProperty({ example: 'Amara' })
  firstName!: string;

  @ApiProperty({ example: 'Okafor' })
  lastName!: string;

  @ApiProperty({ format: 'email', example: 'amara.okafor@example.com' })
  email!: string;

  @ApiProperty({ example: true })
  emailVerified!: boolean;

  @ApiProperty({
    example: '+447700900123',
    nullable: true,
    type: String,
    description: 'E.164, or null when not added. Never shown to other candidates.',
  })
  mobile!: string | null;

  @ApiProperty({
    example: 'GB',
    nullable: true,
    type: String,
    description: 'Home country from onboarding: a number typed without +code is read as its.',
  })
  homeCountry!: string | null;

  @ApiProperty({
    type: PendingEmailDoc,
    nullable: true,
    description: 'A new address waiting for its emailed link; null when none.',
  })
  pendingEmail!: PendingEmailDoc | null;

  @ApiProperty({
    example: true,
    description: 'False for accounts that only log in with Google or Apple.',
  })
  hasPassword!: boolean;

  @ApiProperty({
    format: 'date-time',
    example: '2026-09-12T08:00:00.000Z',
    nullable: true,
    type: String,
  })
  passwordChangedAt!: string | null;

  @ApiProperty({
    type: CandidateDoc,
    description: 'The session candidate, so the webapp shows a new name straight away.',
  })
  candidate!: CandidateDoc;
}

export class EmailChangedDoc {
  @ApiProperty({ format: 'email', example: 'amara.okafor@gmail.com' })
  email!: string;

  @ApiProperty({ example: 2, description: 'Other devices that were logged out.' })
  sessionsEnded!: number;
}

export class PasswordChangedDoc {
  @ApiProperty({ format: 'date-time', example: '2026-12-15T10:15:00.000Z' })
  passwordChangedAt!: string;

  @ApiProperty({ example: 2, description: 'Other devices that were logged out.' })
  sessionsEnded!: number;
}

export class DeviceSessionDoc {
  @ApiProperty({ format: 'uuid', example: '019a7c1e-5b2d-7c40-9a1e-2f3b4c5d6e7f' })
  id!: string;

  @ApiProperty({
    example: 'Chrome on macOS',
    description: "Read from the browser's User-Agent on the server.",
  })
  device!: string;

  @ApiProperty({ enum: ['DESKTOP', 'MOBILE', 'TABLET'], example: 'DESKTOP' })
  kind!: 'DESKTOP' | 'MOBILE' | 'TABLET';

  @ApiProperty({
    example: 'London, GB',
    nullable: true,
    type: String,
    description: 'Approximate city from the network. IP addresses are never returned.',
  })
  location!: string | null;

  @ApiProperty({ format: 'date-time', example: '2026-12-01T09:00:00.000Z' })
  signedInAt!: string;

  @ApiProperty({
    format: 'date-time',
    example: '2026-12-15T08:12:00.000Z',
    description: 'Approximate: updated when that device renews its session.',
  })
  lastActiveAt!: string;

  @ApiProperty({ example: false, description: 'Used in the last 20 minutes.' })
  isActiveNow!: boolean;

  @ApiProperty({ example: false, description: 'The device making this request.' })
  isCurrent!: boolean;
}

export class SignedOutOthersDoc {
  @ApiProperty({ example: 2, description: 'Devices that were logged out.' })
  ended!: number;
}

export class LinkedAccountDoc {
  @ApiProperty({ format: 'uuid', example: '019a7c1e-5b2d-7c40-9a1e-2f3b4c5d6e70' })
  id!: string;

  @ApiProperty({ enum: ['google', 'apple'], example: 'google' })
  provider!: 'google' | 'apple';

  @ApiProperty({
    format: 'email',
    example: 'amara.okafor@gmail.com',
    description: 'The email the provider reported when it was connected.',
  })
  email!: string;

  @ApiProperty({ format: 'date-time', example: '2026-12-01T09:00:00.000Z' })
  linkedAt!: string;

  @ApiProperty({ format: 'date-time', example: '2026-12-14T19:30:00.000Z' })
  lastUsedAt!: string;
}

export class SignInMethodsDoc {
  @ApiProperty({ format: 'email', example: 'amara.okafor@example.com' })
  email!: string;

  @ApiProperty({ example: true, description: 'Email and password works for this account.' })
  hasPassword!: boolean;

  @ApiProperty({ type: [LinkedAccountDoc] })
  linked!: LinkedAccountDoc[];

  @ApiProperty({
    enum: ['apple', 'google'],
    isArray: true,
    example: ['google'],
    description:
      'The Google and Apple rows to show. Nothing connected: both (connect one). Otherwise only the connected ones: a Google account never sees Apple and the other way round.',
  })
  providers!: ('apple' | 'google')[];
}

export class DataExportDownloadDoc {
  @ApiProperty({
    example: 'https://files.studipod.com/data-exports/q3Jx9mZ0.json?X-Amz-Signature=…',
    description: 'A signed link to the file. It carries no personal data.',
  })
  url!: string;

  @ApiProperty({ format: 'date-time', example: '2026-12-15T10:30:00.000Z' })
  expiresAt!: string;
}

export class DataExportDoc {
  @ApiProperty({
    enum: ['none', 'preparing', 'ready', 'failed', 'expired'],
    example: 'ready',
    description:
      'none: never asked. preparing: the file is being built. ready: download it (also emailed). failed: ask again. expired: the 7 days are up.',
  })
  status!: 'none' | 'preparing' | 'ready' | 'failed' | 'expired';

  @ApiProperty({
    format: 'date-time',
    nullable: true,
    type: String,
    example: '2026-12-15T10:15:00.000Z',
  })
  requestedAt!: string | null;

  @ApiProperty({
    format: 'date-time',
    nullable: true,
    type: String,
    example: '2026-12-15T10:16:00.000Z',
  })
  readyAt!: string | null;

  @ApiProperty({
    format: 'date-time',
    nullable: true,
    type: String,
    example: '2026-12-22T10:16:00.000Z',
    description: 'The file and the emailed link stop working then.',
  })
  expiresAt!: string | null;

  @ApiProperty({ nullable: true, type: Number, example: 48213 })
  sizeBytes!: number | null;

  @ApiProperty({
    format: 'date-time',
    nullable: true,
    type: String,
    example: '2026-12-16T10:15:00.000Z',
    description: 'A new request is allowed then (once a day); null when it is now.',
  })
  nextRequestAt!: string | null;

  @ApiProperty({
    type: DataExportDownloadDoc,
    nullable: true,
    description: 'Only while ready: a link that works for 15 minutes.',
  })
  download!: DataExportDownloadDoc | null;
}
