import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsInt, ValidateNested } from 'class-validator';
import { BOOKING_LIMITS as L } from './bookings.constants';

// The booking rules as sent to and returned by the API. Ranges are checked by
// checkBookingSettings so every problem comes back at once, field by field.

export class CustomLengthDto {
  @ApiProperty({ example: true }) @IsBoolean() enabled!: boolean;
  @ApiProperty({ example: 5, minimum: L.customLength.min }) @IsInt() min!: number;
  @ApiProperty({ example: 180, maximum: L.customLength.max }) @IsInt() max!: number;
}

export class MaxPeopleDto {
  @ApiProperty({ example: 10, minimum: L.maxPeople.min, maximum: L.maxPeople.max })
  @IsInt()
  private!: number;
  @ApiProperty({ example: 50, minimum: L.maxPeople.min, maximum: L.maxPeople.max })
  @IsInt()
  group!: number;
  @ApiProperty({ example: 50, minimum: L.maxPeople.min, maximum: L.maxPeople.max })
  @IsInt()
  open!: number;
}

export class VisibilityOptionsDto {
  @ApiProperty({ example: true, description: 'Always on.' }) @IsBoolean() private!: boolean;
  @ApiProperty({ example: true }) @IsBoolean() group!: boolean;
  @ApiProperty({ example: true }) @IsBoolean() open!: boolean;
}

export class ReliabilityDto {
  @ApiProperty({ example: 30, minimum: L.windowDays.min, maximum: L.windowDays.max })
  @IsInt()
  windowDays!: number;
  @ApiProperty({
    example: 3,
    minimum: L.flagAfterStrikes.min,
    maximum: L.flagAfterStrikes.max,
    description: 'Late cancellations and no-shows in the window before Problems flags someone.',
  })
  @IsInt()
  flagAfterStrikes!: number;
  @ApiProperty({
    example: 14,
    minimum: L.restrictionDays.min,
    maximum: L.restrictionDays.max,
    description: 'Suggested length of a restriction.',
  })
  @IsInt()
  restrictionDays!: number;
}

/** What the webapp gets: everything but reliability and the weekly limit. */
export class PublicBookingSettingsDto {
  @ApiProperty({ example: 7, minimum: L.requestExpiryDays.min, maximum: L.requestExpiryDays.max })
  @IsInt()
  requestExpiryDays!: number;

  @ApiProperty({
    type: [Number],
    example: [30, 45, 60, 90],
    description: '1 to 6 different lengths in minutes, ascending, each 5 to 180.',
  })
  @IsArray()
  @ArrayMaxSize(12)
  @IsInt({ each: true })
  sessionLengths!: number[];

  @ApiProperty({ type: CustomLengthDto })
  @ValidateNested()
  @Type(() => CustomLengthDto)
  customLength!: CustomLengthDto;

  @ApiProperty({ type: MaxPeopleDto, description: 'People per session, the organiser included.' })
  @ValidateNested()
  @Type(() => MaxPeopleDto)
  maxPeople!: MaxPeopleDto;

  @ApiProperty({ type: VisibilityOptionsDto, description: 'Which kinds of session can be booked.' })
  @ValidateNested()
  @Type(() => VisibilityOptionsDto)
  visibility!: VisibilityOptionsDto;

  @ApiProperty({
    example: 2,
    minimum: L.lateCancellationHours.min,
    maximum: L.lateCancellationHours.max,
  })
  @IsInt()
  lateCancellationHours!: number;

  @ApiProperty({ example: 10, minimum: L.joinOpensMinutes.min, maximum: L.joinOpensMinutes.max })
  @IsInt()
  joinOpensMinutes!: number;

  @ApiProperty({
    example: 10,
    minimum: L.noShowAfterMinutes.min,
    maximum: L.noShowAfterMinutes.max,
  })
  @IsInt()
  noShowAfterMinutes!: number;

  @ApiProperty({
    example: 120,
    minimum: L.practiseNowExpirySeconds.min,
    maximum: L.practiseNowExpirySeconds.max,
  })
  @IsInt()
  practiseNowExpirySeconds!: number;
}

export class BookingSettingsDto extends PublicBookingSettingsDto {
  @ApiProperty({
    example: 10,
    minimum: L.weeklyBookingLimit.min,
    maximum: L.weeklyBookingLimit.max,
    description: 'Sessions a Free plan candidate can propose in 7 days, Practise now included.',
  })
  @IsInt()
  weeklyBookingLimit!: number;

  @ApiProperty({ type: ReliabilityDto })
  @ValidateNested()
  @Type(() => ReliabilityDto)
  reliability!: ReliabilityDto;
}
