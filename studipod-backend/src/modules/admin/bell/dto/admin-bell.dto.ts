import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { ADMIN_BELL_RULES as RULES } from '../admin-bell.constants';

export class AdminBellQueryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'The last notice of the previous page (`nextCursor`): older ones follow.',
  })
  @IsOptional()
  @IsUUID('all')
  before?: string;

  @ApiPropertyOptional({ example: RULES.pageSize, minimum: 1, maximum: RULES.maxPageSize })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(RULES.maxPageSize)
  limit?: number;
}
