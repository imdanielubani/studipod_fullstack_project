import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { IMPORT_LIMITS, IMPORT_LISTS } from '../catalogue-import-rules';

export class AdminImportRowDto {
  @ApiProperty({ example: 2, description: 'Line in the file; the header is line 1.' })
  @IsInt()
  @Min(2)
  @Max(1_000_000)
  row!: number;

  @ApiProperty({
    example: ['MRCEM Primary', 'GB', 'yes'],
    description: 'Cells in the template’s column order (see `columns`).',
  })
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(IMPORT_LIMITS.cell, { each: true })
  values!: string[];
}

export class AdminRunImportDto {
  @ApiProperty({ enum: IMPORT_LISTS, example: 'exams' })
  @IsIn(IMPORT_LISTS)
  list!: (typeof IMPORT_LISTS)[number];

  @ApiProperty({ example: 'exams-nigeria-dec.csv', maxLength: 200 })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  fileName!: string;

  @ApiProperty({
    type: [AdminImportRowDto],
    maxItems: IMPORT_LIMITS.rows,
    description:
      'Every row of the file, skipped ones included, so the import history can offer them for download. Columns: exams `name, country_code, live`; professions `name, group, popular, live`; languages `code, name, live`.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(IMPORT_LIMITS.rows)
  @ValidateNested({ each: true })
  @Type(() => AdminImportRowDto)
  rows!: AdminImportRowDto[];
}

class ImportRowDisplayDoc {
  @ApiProperty({ example: 'PLAB 3' }) item!: string;
  @ApiProperty({ example: 'ZZ' }) detail!: string;
  @ApiProperty({ example: 'Yes' }) flag!: string;
}

export class AdminSkippedRowDoc {
  @ApiProperty({ example: 6 }) row!: number;
  @ApiProperty({ example: ['PLAB 3', 'ZZ', 'yes'] }) values!: string[];
  @ApiProperty({ example: 'Unknown country code ZZ' }) note!: string;
  @ApiProperty({ type: ImportRowDisplayDoc }) display!: ImportRowDisplayDoc;
}

class ImportByDoc {
  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: String }) id!: string | null;
  @ApiProperty({
    example: 'Daniel Ubani',
    description: '“A former administrator” once their account is gone.',
  })
  name!: string;
}

export class AdminImportDoc {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'exams-nigeria-dec.csv' }) fileName!: string;
  @ApiProperty({ enum: IMPORT_LISTS }) list!: string;
  @ApiProperty({ format: 'date-time' }) importedAt!: string;
  @ApiProperty({ type: ImportByDoc }) by!: ImportByDoc;
  @ApiProperty({ example: 12 }) added!: number;
  @ApiProperty({ example: 3 }) updated!: number;
  @ApiProperty({ example: 4, description: 'Rows already in the list as they are.' })
  unchanged!: number;
  @ApiProperty({ example: ['name', 'country_code', 'live'] }) columns!: string[];
  @ApiProperty({ type: [AdminSkippedRowDoc] }) skipped!: AdminSkippedRowDoc[];
}
