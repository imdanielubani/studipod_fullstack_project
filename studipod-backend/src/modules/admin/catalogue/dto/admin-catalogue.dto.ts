import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { DECLINE_REASONS } from '../admin-catalogue.constants';

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value;
const upper = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;
const lower = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;
const COUNTRY = /^[A-Z]{2}$/;

class Named {
  @ApiProperty({ example: 'MRCEM Primary', maxLength: 120 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;
}

export class AdminCreateExamDto extends Named {
  @ApiProperty({ example: 'GB', description: 'ISO 3166-1 alpha-2 country the exam belongs to.' })
  @Transform(upper)
  @Matches(COUNTRY)
  countryCode!: string;

  @ApiPropertyOptional({ example: true, default: true, description: 'False adds it hidden.' })
  @IsOptional()
  @IsBoolean()
  live?: boolean;
}

export class AdminUpdateExamDto {
  @ApiPropertyOptional({ example: 'Final FRCA', maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ example: 'GB' })
  @IsOptional()
  @Transform(upper)
  @Matches(COUNTRY)
  countryCode?: string;
}

export class AdminCreateProfessionDto extends Named {
  @ApiProperty({ example: 'health' })
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  groupId!: string;

  @ApiPropertyOptional({
    example: false,
    default: false,
    description: 'Show in the first list on onboarding step 3.',
  })
  @IsOptional()
  @IsBoolean()
  popular?: boolean;
}

export class AdminUpdateProfessionDto {
  @ApiPropertyOptional({ example: 'Dentist', maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ example: 'health' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  groupId?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  popular?: boolean;
}

export class AdminCreateLevelDto extends Named {
  @ApiProperty({ example: 'Foundation degree', maxLength: 80, description: 'Shown in summaries.' })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  shortName!: string;

  @ApiPropertyOptional({
    example: 'HND, associate degree',
    maxLength: 120,
    nullable: true,
    type: String,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  hint?: string | null;
}

export class AdminUpdateLevelDto {
  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;
  @ApiPropertyOptional({ maxLength: 80 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  shortName?: string;
  @ApiPropertyOptional({
    maxLength: 120,
    nullable: true,
    type: String,
    description: 'Empty removes the hint.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  hint?: string | null;
}

export class AdminReorderLevelsDto {
  @ApiProperty({
    example: ['secondary', 'a-level', 'diploma'],
    description: 'Every level id, in the new order.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsString({ each: true })
  ids!: string[];
}

export class AdminGroupDto extends Named {}

export class AdminCreateLanguageDto extends Named {
  @ApiProperty({ example: 'tl', description: 'ISO 639-1 code (2 letters) or a 3-letter code.' })
  @Transform(lower)
  @Matches(/^[a-z]{2,3}$/)
  code!: string;
}

export class AdminUpdateLanguageDto extends Named {}

export class AdminTimezoneDto {
  @ApiProperty({ example: 'America/New_York', description: 'IANA time zone.' })
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  id!: string;

  @ApiPropertyOptional({
    example: 'Eastern time',
    maxLength: 60,
    description: 'Shown when a region has several. Defaults to the region name.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(60)
  name?: string;
}

export class AdminCreateRegionDto extends Named {
  @ApiProperty({
    type: [AdminTimezoneDto],
    description: '1 to 4 time zones. More than one: candidates pick theirs.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  @ValidateNested({ each: true })
  @Type(() => AdminTimezoneDto)
  timezones!: AdminTimezoneDto[];
}

export class AdminUpdateRegionDto {
  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;
  @ApiPropertyOptional({ type: [AdminTimezoneDto] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  @ValidateNested({ each: true })
  @Type(() => AdminTimezoneDto)
  timezones?: AdminTimezoneDto[];
}

class Notify {
  @ApiPropertyOptional({
    example: true,
    default: true,
    description: 'Email the candidates who asked.',
  })
  @IsOptional()
  @IsBoolean()
  notify?: boolean;
}

export class AdminAddFromRequestDto extends Notify {
  @ApiProperty({
    example: 'MRCEM Primary',
    description: 'The name to add (fix the spelling here).',
  })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({
    example: 'GB',
    description: 'Exams: the country. Defaults to the requested one.',
  })
  @IsOptional()
  @Transform(upper)
  @Matches(COUNTRY)
  countryCode?: string;

  @ApiPropertyOptional({ example: 'health', description: 'Professions: the group (required).' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  groupId?: string;
}

export class AdminMatchRequestDto extends Notify {
  @ApiProperty({ example: 'nurse-midwife', description: 'The existing exam or profession id.' })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  itemId!: string;
}

export class AdminDeclineRequestDto extends Notify {
  @ApiProperty({ enum: DECLINE_REASONS, example: 'not-supported' })
  @IsIn(DECLINE_REASONS)
  reason!: (typeof DECLINE_REASONS)[number];

  @ApiPropertyOptional({
    maxLength: 500,
    example: 'StudiPod focuses on professional licensing exams for now.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  message?: string;
}

export class AdminRequestsQueryDto {
  @ApiPropertyOptional({
    enum: ['waiting', 'added', 'declined'],
    default: 'waiting',
    description: '`added` includes matched requests.',
  })
  @IsOptional()
  @IsIn(['waiting', 'added', 'declined'])
  status?: 'waiting' | 'added' | 'declined';
}
