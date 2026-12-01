import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, Matches, MaxLength, MinLength } from 'class-validator';

// Request bodies for /api/v1/admin/auth/*. Unknown properties are rejected by
// the global ValidationPipe. Length caps stop oversized input reaching Argon2.

const MAX_EMAIL_LENGTH = 254;
const MAX_PASSWORD_INPUT_LENGTH = 1024;
const MAX_TOKEN_LENGTH = 2048;
const EXAMPLE_CHALLENGE_ID = '01a23106-21fb-747e-aada-684a55c49981';

export class SignInDto {
  @ApiProperty({
    example: 'daniel.ubani@studipod.com',
    maxLength: MAX_EMAIL_LENGTH,
    description: 'Work email. Case and surrounding spaces are ignored.',
  })
  @IsEmail()
  @MaxLength(MAX_EMAIL_LENGTH)
  email!: string;

  @ApiProperty({
    example: 'violet-harbour-lantern-92',
    format: 'password',
    maxLength: MAX_PASSWORD_INPUT_LENGTH,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_PASSWORD_INPUT_LENGTH)
  password!: string;
}

export class VerifyCodeDto {
  @ApiProperty({ example: EXAMPLE_CHALLENGE_ID, description: 'From the sign-in response.' })
  @IsString()
  @MaxLength(64)
  challengeId!: string;

  @ApiProperty({
    example: '042917',
    pattern: '^\\d{6}$',
    description: 'The 6-digit code from the email.',
  })
  @Matches(/^\d{6}$/, { message: 'code must be 6 digits' })
  code!: string;
}

export class ResendCodeDto {
  @ApiProperty({ example: EXAMPLE_CHALLENGE_ID })
  @IsString()
  @MaxLength(64)
  challengeId!: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: 'daniel.ubani@studipod.com', maxLength: MAX_EMAIL_LENGTH })
  @IsEmail()
  @MaxLength(MAX_EMAIL_LENGTH)
  email!: string;
}

export class ResetTokenDto {
  @ApiProperty({
    example: 'tIf-eQ3ygFBMiUKxpZ0EwculIyyKVO3IXJYm9m5RrLI',
    description: 'The `token` query parameter of the emailed link.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_TOKEN_LENGTH)
  token!: string;
}

export class ResetPasswordDto extends ResetTokenDto {
  /** Policy limits (12–128) are checked by PasswordPolicy so the client gets a precise rule. */
  @ApiProperty({
    example: 'Copper-meadow-signal-47',
    format: 'password',
    description:
      '12–128 characters, with at least one uppercase letter and one special character (not a letter, digit or space); must not contain your name or email or appear in a known data breach.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_PASSWORD_INPUT_LENGTH)
  password!: string;
}

export class AccessRequestDto {
  @ApiProperty({
    example: 'eyJhbGciOiJIUzUxMiJ9.eyJwdXJwb3NlIjoiYWNjZXNzLXJlcXVlc3QifQ.signature',
    description: 'From `error.meta.accessRequestToken` of an ADMIN_ACCESS_DENIED sign-in response.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_TOKEN_LENGTH)
  accessRequestToken!: string;
}
