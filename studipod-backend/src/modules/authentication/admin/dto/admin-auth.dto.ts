import { IsEmail, IsString, Matches, MaxLength, MinLength } from 'class-validator';

// Request bodies for /api/v1/admin/auth/*. Unknown properties are rejected by
// the global ValidationPipe. Length caps stop oversized input reaching Argon2.

const MAX_EMAIL_LENGTH = 254;
const MAX_PASSWORD_INPUT_LENGTH = 1024;
const MAX_TOKEN_LENGTH = 2048;

export class SignInDto {
  @IsEmail()
  @MaxLength(MAX_EMAIL_LENGTH)
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(MAX_PASSWORD_INPUT_LENGTH)
  password!: string;
}

export class VerifyCodeDto {
  @IsString()
  @MaxLength(64)
  challengeId!: string;

  @Matches(/^\d{6}$/, { message: 'code must be 6 digits' })
  code!: string;
}

export class ResendCodeDto {
  @IsString()
  @MaxLength(64)
  challengeId!: string;
}

export class ForgotPasswordDto {
  @IsEmail()
  @MaxLength(MAX_EMAIL_LENGTH)
  email!: string;
}

export class ResetTokenDto {
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_TOKEN_LENGTH)
  token!: string;
}

export class ResetPasswordDto extends ResetTokenDto {
  /** Policy limits (12–128) are checked by PasswordPolicy so the client gets a precise rule. */
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_PASSWORD_INPUT_LENGTH)
  password!: string;
}

export class AccessRequestDto {
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_TOKEN_LENGTH)
  accessRequestToken!: string;
}
