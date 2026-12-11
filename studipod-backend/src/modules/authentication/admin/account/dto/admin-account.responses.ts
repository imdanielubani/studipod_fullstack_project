import { ApiProperty } from '@nestjs/swagger';
import { SignInEventDoc } from '../../dto/admin-auth.responses';

// OpenAPI models for the `data` of each /admin/me response.
// They describe the shapes returned by the services; they are not instantiated.

class PasswordAgeDoc {
  @ApiProperty({ format: 'date-time', example: '2026-10-20T12:00:00.000Z' })
  lastChangedAt!: string;

  @ApiProperty({ example: 90, description: 'Passwords should be changed this often.' })
  maxAgeDays!: number;
}

export class AccountProfileDoc {
  @ApiProperty({ example: '01a23106-0cd9-7027-9cf7-7790c2bceec4', format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'daniel.ubani@studipod.com' })
  email!: string;

  @ApiProperty({ example: 'Daniel' })
  firstName!: string;

  @ApiProperty({ example: 'Ubani' })
  lastName!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Daniel Ubani' })
  displayName!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'Platform Lead' })
  jobTitle!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '+234 ••• 4214',
    description: 'The full number is never returned.',
  })
  phoneMasked!: string | null;

  @ApiProperty({
    type: String,
    format: 'uri',
    nullable: true,
    example:
      'https://media.studipod.com/admins/01a23106-0cd9-7027-9cf7-7790c2bceec4/photo-4f1c2d3e-5a6b-4c7d-8e9f-0a1b2c3d4e5f.webp',
    description: 'Square 512 px WebP. Null when no photo is set: show initials.',
  })
  photoUrl!: string | null;

  @ApiProperty({ enum: ['ACTIVE', 'DISABLED'], example: 'ACTIVE' })
  status!: string;

  @ApiProperty({ type: [String], example: ['super-admin'] })
  roles!: string[];

  @ApiProperty({ example: 22 })
  permissionCount!: number;

  @ApiProperty({
    example: 8,
    description: 'Permissions that change data or expose security information.',
  })
  sensitivePermissionCount!: number;

  @ApiProperty({ format: 'date-time', example: '2026-01-12T09:30:00.000Z' })
  memberSince!: string;

  @ApiProperty({ example: 'Africa/Lagos', description: 'IANA time zone.' })
  timeZone!: string;

  @ApiProperty({
    type: SignInEventDoc,
    nullable: true,
    description: 'The sign-in before the current session, if any.',
  })
  lastSignIn!: SignInEventDoc | null;

  @ApiProperty({ type: PasswordAgeDoc })
  password!: PasswordAgeDoc;
}

class DeviceDoc {
  @ApiProperty({ example: 'Chrome on Windows' })
  label!: string;

  @ApiProperty({ enum: ['DESKTOP', 'MOBILE', 'TABLET'], example: 'DESKTOP' })
  kind!: string;
}

export class AccountSessionDoc {
  @ApiProperty({ example: '01a23106-21fb-747e-aada-684a55c49981', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: DeviceDoc })
  device!: DeviceDoc;

  @ApiProperty({ type: String, nullable: true, example: 'Lagos, NG' })
  location!: string | null;

  @ApiProperty({ type: String, nullable: true, example: '102.89.•••.14' })
  ipMasked!: string | null;

  @ApiProperty({ format: 'date-time', example: '2026-12-01T16:45:00.000Z' })
  lastActiveAt!: string;

  @ApiProperty({ example: true, description: 'The session making this request. Listed first.' })
  isCurrent!: boolean;
}

export class AccountSignInEventDoc {
  @ApiProperty({ example: '01a23106-4c1d-7a8e-b0f3-1d2e3f4a5b6c', format: 'uuid' })
  id!: string;

  @ApiProperty({
    enum: ['SIGN_IN_SUCCEEDED', 'SIGN_IN_FAILED', 'PASSWORD_CHANGED'],
    example: 'SIGN_IN_FAILED',
  })
  type!: string;

  @ApiProperty({ format: 'date-time', example: '2026-11-30T22:41:00.000Z' })
  at!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Chrome on Windows' })
  deviceLabel!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'Ibadan, NG' })
  location!: string | null;

  @ApiProperty({ type: String, nullable: true, example: '41.58.•••.7' })
  ipMasked!: string | null;

  @ApiProperty({
    enum: ['WRONG_PASSWORD', 'WRONG_CODE', 'ACCOUNT_LOCKED'],
    nullable: true,
    example: 'WRONG_PASSWORD',
    description: 'Failed attempts only.',
  })
  failureReason!: string | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: null,
    description: 'Password changes only.',
  })
  otherSessionsSignedOut!: number | null;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    example: null,
    description: 'When the administrator reported the attempt as "This wasn\'t me".',
  })
  reportedAt!: string | null;
}

export class SignedOutSessionsDoc {
  @ApiProperty({ example: 2 })
  signedOutCount!: number;
}

export class PasswordChangedDoc {
  @ApiProperty({ example: 2, description: 'Every other session is signed out.' })
  otherSessionsSignedOut!: number;
}
