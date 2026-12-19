import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

// Request bodies for the two-step endpoints. Unknown properties are rejected by the global
// ValidationPipe.

const MAX_PASSWORD_INPUT_LENGTH = 1024;
const MAX_CHALLENGE_TOKEN_LENGTH = 128;
/** A recovery code as typed: 10 characters, maybe with a dash or spaces. */
const MAX_RECOVERY_CODE_INPUT_LENGTH = 32;

const stripSpaces = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.replace(/\s/g, '') : value;

function AuthenticatorCode(required: boolean): PropertyDecorator {
  return (target, key) => {
    (required ? ApiProperty : ApiPropertyOptional)({
      example: '492817',
      pattern: '^\\d{6}$',
      description: 'The 6-digit code the authenticator app shows now.',
    })(target, key);
    Transform(stripSpaces)(target, key);
    if (!required) IsOptional()(target, key);
    IsString()(target, key);
    Matches(/^\d{6}$/, { message: 'code must be 6 digits' })(target, key);
  };
}

function RecoveryCode(): PropertyDecorator {
  return (target, key) => {
    ApiPropertyOptional({
      example: 'k7m2q-x9p4t',
      maxLength: MAX_RECOVERY_CODE_INPUT_LENGTH,
      description: 'One of the recovery codes (works once). Case, spaces and the dash are ignored.',
    })(target, key);
    IsOptional()(target, key);
    IsString()(target, key);
    MinLength(1)(target, key);
    MaxLength(MAX_RECOVERY_CODE_INPUT_LENGTH)(target, key);
  };
}

function CurrentPassword(): PropertyDecorator {
  return (target, key) => {
    ApiPropertyOptional({
      format: 'password',
      maxLength: MAX_PASSWORD_INPUT_LENGTH,
      description: 'The current password. Wrong ones count toward the 5-try pause.',
    })(target, key);
    IsOptional()(target, key);
    IsString()(target, key);
    MaxLength(MAX_PASSWORD_INPUT_LENGTH)(target, key);
  };
}

export class ConfirmTwoStepSetupDto {
  @AuthenticatorCode(true)
  code!: string;
}

export class RegenerateRecoveryCodesDto {
  @AuthenticatorCode(false)
  code?: string;

  @CurrentPassword()
  password?: string;
}

export class TurnOffTwoStepDto {
  @CurrentPassword()
  password?: string;

  @AuthenticatorCode(false)
  code?: string;

  @RecoveryCode()
  recoveryCode?: string;
}

export class VerifyTwoStepDto {
  @ApiProperty({
    example: 'Q2hhbGxlbmdlVG9rZW4tZXhhbXBsZS0wMTIzNDU2Nzg5YWJj',
    maxLength: MAX_CHALLENGE_TOKEN_LENGTH,
    description: 'The `challengeToken` from log in. Works once, for 5 minutes.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_CHALLENGE_TOKEN_LENGTH)
  challengeToken!: string;

  @AuthenticatorCode(false)
  code?: string;

  @RecoveryCode()
  recoveryCode?: string;
}
