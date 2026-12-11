import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import {
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  registerDecorator,
  ValidateIf,
  type ValidationOptions,
} from 'class-validator';
import { ADMIN_ACCOUNT_RULES as RULES } from '../admin-account.constants';

// Request bodies for /api/v1/admin/me/*. Unknown properties are rejected by
// the global ValidationPipe.

const MAX_PASSWORD_INPUT_LENGTH = 1024;
const PHONE_CHARACTERS = /^\+[\d\s().-]+$/;

/** Trims strings; turns an empty optional value into null ("remove it"). */
const trimmed = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;
const trimmedOrNull = ({ value }: TransformFnParams): unknown => {
  if (typeof value !== 'string') return value;
  const result = value.trim();
  return result.length > 0 ? result : null;
};

/** International format: a leading + then 8–15 digits; spaces, dots, dashes and brackets allowed. */
export function isInternationalPhone(value: unknown): boolean {
  if (typeof value !== 'string' || !PHONE_CHARACTERS.test(value)) return false;
  const digits = value.replace(/\D/g, '').length;
  return digits >= RULES.phoneMinDigits && digits <= RULES.phoneMaxDigits;
}

function IsInternationalPhone(options?: ValidationOptions): PropertyDecorator {
  return (target, propertyName) => {
    registerDecorator({
      name: 'isInternationalPhone',
      target: target.constructor,
      propertyName: String(propertyName),
      ...(options ? { options } : {}),
      validator: { validate: isInternationalPhone },
    });
  };
}

export class UpdateProfileDto {
  @ApiProperty({ example: 'Daniel', minLength: 1, maxLength: RULES.nameMaxLength })
  @Transform(trimmed)
  @IsString()
  @MinLength(1)
  @MaxLength(RULES.nameMaxLength)
  firstName!: string;

  @ApiProperty({ example: 'Ubani', minLength: 1, maxLength: RULES.nameMaxLength })
  @Transform(trimmed)
  @IsString()
  @MinLength(1)
  @MaxLength(RULES.nameMaxLength)
  lastName!: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'Daniel Ubani',
    minLength: RULES.displayNameMinLength,
    maxLength: RULES.displayNameMaxLength,
    description: 'Null or empty removes it. Omit to keep the saved value.',
  })
  @Transform(trimmedOrNull)
  @IsOptional()
  @IsString()
  @MinLength(RULES.displayNameMinLength)
  @MaxLength(RULES.displayNameMaxLength)
  displayName?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'Platform Lead',
    maxLength: RULES.jobTitleMaxLength,
    description: 'Null or empty removes it. Omit to keep the saved value.',
  })
  @Transform(trimmedOrNull)
  @IsOptional()
  @IsString()
  @MaxLength(RULES.jobTitleMaxLength)
  jobTitle?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '+234 803 123 4214',
    maxLength: RULES.phoneMaxLength,
    description:
      'Security-alert phone: + then 8–15 digits. Omit to keep the saved number; null removes it.',
  })
  @Transform(trimmedOrNull)
  @ValidateIf((_object, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(RULES.phoneMaxLength)
  @IsInternationalPhone()
  phone?: string | null;
}

export class ChangePasswordDto {
  @ApiProperty({
    example: 'violet-harbour-lantern-92',
    format: 'password',
    maxLength: MAX_PASSWORD_INPUT_LENGTH,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_PASSWORD_INPUT_LENGTH)
  currentPassword!: string;

  @ApiProperty({
    example: 'Copper-meadow-signal-47',
    format: 'password',
    description:
      'Same rules as password reset: 12–128 characters, at least one uppercase letter and one special character, no name or email, not in a known data breach.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_PASSWORD_INPUT_LENGTH)
  newPassword!: string;
}
