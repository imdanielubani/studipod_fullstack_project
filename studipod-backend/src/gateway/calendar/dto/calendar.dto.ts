import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional } from 'class-validator';

// Request shapes of the calendar endpoints. Unknown properties are rejected by the global
// ValidationPipe.

const toBoolean = ({ value }: TransformFnParams): unknown => {
  if (value === 'true' || value === true) return true;
  if (value === 'false' || value === false) return false;
  return value;
};

export class ConnectCalendarDto {
  @ApiPropertyOptional({
    enum: ['settings', 'calendar'],
    default: 'settings',
    description:
      'Where the browser comes back to: Settings › Connected accounts, or Calendar › Sync.',
  })
  @IsOptional()
  @IsIn(['settings', 'calendar'])
  returnTo?: 'settings' | 'calendar';
}

export class DisconnectCalendarQueryDto {
  @ApiPropertyOptional({
    default: true,
    description: 'Also remove the StudiPod sessions StudiPod added to this calendar.',
  })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  removeEvents?: boolean;
}
