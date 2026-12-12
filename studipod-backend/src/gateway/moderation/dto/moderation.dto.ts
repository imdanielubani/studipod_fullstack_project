import { ApiProperty } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import { IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { MODERATION_RULES as RULES } from '../../../modules/moderation/moderation.constants';

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;
const MESSAGE_EXAMPLE =
  'The messages were a joke between friends and he has told you so. Please look again.';
const TOKEN_EXAMPLE = 'q1w2e3r4t5y6u7i8o9p0a1s2d3f4g5h6j7k8l9z0x1c';

export class AppealDto {
  @ApiProperty({ example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' })
  @IsUUID()
  decisionId!: string;

  @ApiProperty({ example: MESSAGE_EXAMPLE, minLength: RULES.appealMin, maxLength: RULES.appealMax })
  @Transform(trim)
  @IsString()
  @MinLength(RULES.appealMin)
  @MaxLength(RULES.appealMax)
  message!: string;
}

export class TokenAppealDto {
  @ApiProperty({ example: TOKEN_EXAMPLE, description: 'From the link in the email.' })
  @IsString()
  @MinLength(20)
  @MaxLength(200)
  token!: string;

  @ApiProperty({ example: MESSAGE_EXAMPLE, minLength: RULES.appealMin, maxLength: RULES.appealMax })
  @Transform(trim)
  @IsString()
  @MinLength(RULES.appealMin)
  @MaxLength(RULES.appealMax)
  message!: string;
}

export class TokenQueryDto {
  @ApiProperty({ example: TOKEN_EXAMPLE })
  @IsString()
  @MinLength(20)
  @MaxLength(200)
  token!: string;
}
