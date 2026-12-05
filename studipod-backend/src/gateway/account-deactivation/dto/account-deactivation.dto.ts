import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import {
  DEACTIVATION_REASONS,
  DEACTIVATION_RULES,
  type DeactivationReason,
} from '../../../modules/users/account-deactivation';

const MAX_PASSWORD_INPUT_LENGTH = 1024;

export class RequestDeactivationDto {
  @ApiProperty({ enum: DEACTIVATION_REASONS, example: 'passed-exam' })
  @IsIn(DEACTIVATION_REASONS)
  reason!: DeactivationReason;

  @ApiPropertyOptional({
    example: 'I passed in November, thanks for the help!',
    maxLength: DEACTIVATION_RULES.detailsMaxLength,
  })
  @IsOptional()
  @IsString()
  @MaxLength(DEACTIVATION_RULES.detailsMaxLength)
  details?: string;

  @ApiPropertyOptional({
    example: 'Harbour#Lantern92',
    format: 'password',
    description:
      'Required when the account has a password. Accounts that only log in with Google or Apple leave it out.',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_PASSWORD_INPUT_LENGTH)
  password?: string;
}

export class DeactivationRequestDoc {
  @ApiProperty({
    enum: ['none', 'pending', 'declined'],
    example: 'pending',
    description:
      'none: never asked (or cancelled). pending: waiting for StudiPod. declined: StudiPod kept the account (see `declineMessage`); the candidate can ask again.',
  })
  status!: 'none' | 'pending' | 'declined';

  @ApiProperty({
    example: true,
    description: 'Asking needs the password. False for accounts that only use Google or Apple.',
  })
  needsPassword!: boolean;

  @ApiPropertyOptional({ enum: DEACTIVATION_REASONS, example: 'passed-exam' })
  reason?: DeactivationReason;

  @ApiPropertyOptional({ example: 'I passed in November, thanks for the help!' })
  details?: string | null;

  @ApiPropertyOptional({ format: 'date-time', example: '2026-11-03T09:12:00.000Z' })
  requestedAt?: string;

  @ApiPropertyOptional({
    format: 'date-time',
    example: '2026-12-03T09:12:00.000Z',
    description: 'StudiPod answers by then (30 days after the request).',
  })
  answerBy?: string;

  @ApiPropertyOptional({ format: 'date-time', example: '2026-11-21T14:02:00.000Z' })
  decidedAt?: string | null;

  @ApiPropertyOptional({
    example: 'You have an open support ticket about a refund. We’ll close it first.',
    description: 'Only when declined: what StudiPod told the candidate (also emailed).',
  })
  declineMessage?: string | null;
}
