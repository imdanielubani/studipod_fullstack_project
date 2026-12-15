import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { NewPassword } from '../../candidate-auth/dto/candidate-auth.dto';
import { ACCOUNT_RULES as RULES } from '../account.constants';

// Request bodies for /api/v1/account/*. Unknown properties are rejected by the global
// ValidationPipe. Length caps stop oversized input reaching Argon2.

const MAX_PASSWORD_INPUT_LENGTH = 1024;
const MAX_TOKEN_LENGTH = 2048;

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class UpdateAccountDto {
  @ApiPropertyOptional({ example: 'Amara', maxLength: RULES.nameMaxLength })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(RULES.nameMaxLength)
  firstName?: string;

  @ApiPropertyOptional({ example: 'Okafor', maxLength: RULES.nameMaxLength })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(RULES.nameMaxLength)
  lastName?: string;

  @ApiPropertyOptional({
    example: '+44 7700 900123',
    nullable: true,
    type: String,
    maxLength: RULES.mobileInputMaxLength,
    description:
      'Optional. With its country code ("+44 7700 900123" or "0044…"), or without one, read as a number in the home country from onboarding. Stored and returned in E.164. Empty or null removes it.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(RULES.mobileInputMaxLength)
  mobile?: string | null;
}

export class RequestEmailChangeDto {
  @ApiProperty({
    example: 'amara.okafor@gmail.com',
    maxLength: RULES.emailMaxLength,
    description: 'The new address. Case and surrounding spaces are ignored.',
  })
  @Transform(trim)
  @IsEmail()
  @MaxLength(RULES.emailMaxLength)
  newEmail!: string;

  @ApiPropertyOptional({
    example: 'Harbour#Lantern92',
    format: 'password',
    description:
      'The current password. Required: accounts that only log in with Google or Apple set a password first (EMAIL_CHANGE_NEEDS_PASSWORD).',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_PASSWORD_INPUT_LENGTH)
  password?: string;
}

export class ConfirmEmailChangeDto {
  @ApiProperty({
    example: 'q3Jx9mZ0b8Vt1Kc2YpQe7sWfLr4Nh6Ug5Ad0Ti8Ok1E',
    description: 'The `token` from the link emailed to the new address.',
    maxLength: MAX_TOKEN_LENGTH,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_TOKEN_LENGTH)
  token!: string;
}

export class ChangePasswordDto {
  @ApiProperty({ example: 'Harbour#Lantern92', format: 'password' })
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_PASSWORD_INPUT_LENGTH)
  currentPassword!: string;

  @NewPassword()
  newPassword!: string;
}
