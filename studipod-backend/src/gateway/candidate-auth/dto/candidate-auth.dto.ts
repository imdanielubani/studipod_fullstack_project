import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  Equals,
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { CANDIDATE_PASSWORD_RULES as RULES } from '../candidate-auth.constants';

// Request bodies for /api/v1/auth/*. Unknown properties are rejected by the global
// ValidationPipe. Length caps stop oversized input reaching Argon2.

const MAX_EMAIL_LENGTH = 254;
const MAX_NAME_LENGTH = 100;
const MAX_PASSWORD_INPUT_LENGTH = 1024;
const MAX_TOKEN_LENGTH = 2048;

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/** A new password: the same rule as the webapp's live checklist. */
export function NewPassword(): PropertyDecorator {
  return (target, key) => {
    ApiProperty({
      example: 'Harbour#Lantern92',
      format: 'password',
      minLength: RULES.minLength,
      maxLength: RULES.maxLength,
      description:
        'At least 8 characters, with a letter, a number and a special character (anything that is not a letter, digit or space).',
    })(target, key);
    IsString()(target, key);
    MinLength(RULES.minLength)(target, key);
    MaxLength(RULES.maxLength)(target, key);
    Matches(RULES.letter, { message: 'password needs a letter' })(target, key);
    Matches(RULES.number, { message: 'password needs a number' })(target, key);
    Matches(RULES.special, { message: 'password needs a special character' })(target, key);
  };
}

export class CandidateSignUpDto {
  @ApiProperty({ example: 'Amara', maxLength: MAX_NAME_LENGTH })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_NAME_LENGTH)
  firstName!: string;

  @ApiProperty({ example: 'Okafor', maxLength: MAX_NAME_LENGTH })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_NAME_LENGTH)
  lastName!: string;

  @ApiProperty({
    example: 'amara.okafor@example.com',
    maxLength: MAX_EMAIL_LENGTH,
    description: 'Case and surrounding spaces are ignored.',
  })
  @Transform(trim)
  @IsEmail()
  @MaxLength(MAX_EMAIL_LENGTH)
  email!: string;

  @NewPassword()
  password!: string;

  @ApiProperty({ example: true, description: 'Must be true: Terms and Privacy Policy accepted.' })
  @Equals(true)
  acceptedTerms!: true;
}

export class CandidateLogInDto {
  @ApiProperty({ example: 'amara.okafor@example.com', maxLength: MAX_EMAIL_LENGTH })
  @Transform(trim)
  @IsEmail()
  @MaxLength(MAX_EMAIL_LENGTH)
  email!: string;

  @ApiProperty({ example: 'Harbour#Lantern92', format: 'password' })
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_PASSWORD_INPUT_LENGTH)
  password!: string;

  @ApiProperty({
    example: true,
    description:
      '"Keep me logged in". True: the session lasts 30 days from the last use. False: it ends when the browser closes.',
  })
  @IsBoolean()
  remember!: boolean;
}

export class CandidateLogOutDto {
  @ApiPropertyOptional({
    example: false,
    default: false,
    description: 'True ends every session of this account, on every device.',
  })
  @IsOptional()
  @IsBoolean()
  allDevices?: boolean;
}

export class CandidateVerifyEmailDto {
  @ApiProperty({ example: '042917', pattern: '^[0-9]{6}$' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'code must be 6 digits' })
  code!: string;
}

export class CandidateForgotPasswordDto {
  @ApiProperty({ example: 'amara.okafor@example.com', maxLength: MAX_EMAIL_LENGTH })
  @Transform(trim)
  @IsEmail()
  @MaxLength(MAX_EMAIL_LENGTH)
  email!: string;
}

export class CandidateResetTokenDto {
  @ApiProperty({
    example: 'q3Jx9mZ0b8Vt1Kc2YpQe7sWfLr4Nh6Ug5Ad0Ti8Ok1E',
    description: 'The `token` from the emailed reset link.',
    maxLength: MAX_TOKEN_LENGTH,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_TOKEN_LENGTH)
  token!: string;
}

export class CandidateResetPasswordDto extends CandidateResetTokenDto {
  @NewPassword()
  password!: string;

  @ApiProperty({
    example: true,
    description: 'True (the webapp default) ends every existing session of the account.',
  })
  @IsBoolean()
  logOutOtherDevices!: boolean;
}

export class CandidateGoogleLogInDto {
  @ApiProperty({
    example: '4/0AVMBsJjKp5xQ2vN8rT1yZ3wE6uI9oP0aS2dF4gH6jK8lZ1xC3vB5nM7qW9eR',
    description:
      "The one-time authorization code from Google's sign-in pop-up in the webapp (Google Identity Services code client, `ux_mode: popup`). Valid a few minutes and only once; send it straight after the pop-up.",
    maxLength: 2048,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(2048)
  code!: string;
}

export class CandidateFirebaseLogInDto {
  @ApiProperty({
    example: 'eyJhbGciOiJSUzI1NiIsImtpZCI6IjFlOWdkazcifQ.eyJpc3MiOiJodHRwczovL3NlY3VyZXRva2Vu…',
    description:
      'The Firebase Authentication ID token from Apple sign-in in the webapp (`user.getIdToken()`). Valid about one hour; send it straight after the pop-up.',
    maxLength: 8192,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(8192)
  idToken!: string;
}
