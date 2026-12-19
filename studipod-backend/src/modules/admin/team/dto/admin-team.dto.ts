import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ALL_PERMISSION_KEYS } from '../../permissions/permission-catalogue';
import {
  ADMINISTRATOR_FILTERS,
  TEAM_RULES as RULES,
  type AdministratorFilter,
} from '../admin-team.constants';

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;
const trimOrUndefined = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() || undefined : value;

class PageDto {
  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: RULES.maxPage })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(RULES.maxPage)
  page?: number;

  @ApiPropertyOptional({ default: RULES.pageSize, minimum: 1, maximum: RULES.maxPageSize })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(RULES.maxPageSize)
  pageSize?: number;
}

export class AdministratorsQueryDto extends PageDto {
  @ApiPropertyOptional({ maxLength: RULES.searchMaxLength, description: 'Name or email.' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MaxLength(RULES.searchMaxLength)
  q?: string;

  @ApiPropertyOptional({ enum: ADMINISTRATOR_FILTERS, default: 'all' })
  @IsOptional()
  @IsIn(ADMINISTRATOR_FILTERS)
  status?: AdministratorFilter;

  @ApiPropertyOptional({ format: 'uuid', description: 'Only administrators with this role.' })
  @IsOptional()
  @IsUUID('all')
  roleId?: string;
}

export class RolesQueryDto extends PageDto {
  @ApiPropertyOptional({ maxLength: RULES.searchMaxLength, description: 'Role name.' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MaxLength(RULES.searchMaxLength)
  q?: string;
}

export class ReasonDto {
  @ApiProperty({
    example: 'Moved to the Clinical Content team.',
    maxLength: RULES.reasonMax,
    description: 'Why. Recorded in the audit log.',
  })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(RULES.reasonMax)
  reason!: string;
}

export class InviteAdministratorDto {
  @ApiProperty({ example: 'Grace', maxLength: RULES.nameMax })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(RULES.nameMax)
  firstName!: string;

  @ApiProperty({ example: 'Hopper', maxLength: RULES.nameMax })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(RULES.nameMax)
  lastName!: string;

  @ApiProperty({
    example: 'grace.hopper@studipod.com',
    description: 'A work address on the staff domain.',
  })
  @Transform(trim)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ format: 'uuid', description: 'The role they get.' })
  @IsUUID('all')
  roleId!: string;
}

export class ChangeRoleDto extends ReasonDto {
  @ApiProperty({ format: 'uuid', description: 'Their new (only) role.' })
  @IsUUID('all')
  roleId!: string;
}

export class RoleDto {
  @ApiProperty({
    example: 'Clinical Content Lead',
    minLength: RULES.roleNameMin,
    maxLength: RULES.roleNameMax,
  })
  @Transform(trim)
  @IsString()
  @MinLength(RULES.roleNameMin)
  @MaxLength(RULES.roleNameMax)
  @Matches(/^[\p{L}\p{N}][\p{L}\p{N} &'()/,.-]*$/u, {
    message: "name can use letters, numbers, spaces and & ' ( ) / , . -",
  })
  name!: string;

  @ApiPropertyOptional({ maxLength: RULES.roleDescriptionMax, nullable: true })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(RULES.roleDescriptionMax)
  description?: string | null;

  @ApiProperty({
    type: [String],
    example: ['dashboard.view', 'exams.view', 'exams.manage'],
    description: 'Permission keys from the catalogue (GET /admin/roles/catalogue).',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(ALL_PERMISSION_KEYS.length)
  @IsIn(ALL_PERMISSION_KEYS, { each: true })
  permissions!: string[];
}

export class UpdateRoleDto extends RoleDto {
  @ApiProperty({ example: 'Content leads now approve resources.', maxLength: RULES.reasonMax })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(RULES.reasonMax)
  reason!: string;
}

export class DeleteRoleDto extends ReasonDto {
  @ApiPropertyOptional({
    format: 'uuid',
    nullable: true,
    description: 'Required when someone has the role: the role they move to.',
  })
  @IsOptional()
  @IsUUID('all')
  reassignToRoleId?: string | null;
}

export class ConfirmCodeDto {
  @ApiProperty({ example: '042917', description: 'The 6-digit code emailed to you.' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'code must be 6 digits' })
  code!: string;
}
