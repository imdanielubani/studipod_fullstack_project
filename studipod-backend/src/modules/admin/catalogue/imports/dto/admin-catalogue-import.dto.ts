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
    example: [
      'Final FRCA',
      'GB',
      'Health',
      'Royal College of Anaesthetists',
      'The final anaesthesia exam.',
      '',
      'Clinical anaesthesia; Pharmacology',
      'Mar; Sep',
      'yes',
    ],
    description: `Cells in the template’s column order, up to ${IMPORT_LIMITS.cell} characters each. A column the file left out is an empty cell.`,
  })
  @IsArray()
  @ArrayMaxSize(12)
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
      'Every row of the file, skipped ones included, so the import history can offer them for download. ' +
      'Columns: exams `name, country_code, category, exam_body, summary, about, covers, usual_months, live`; professions `name, group, popular, live`; languages `code, name, live`. ' +
      'For an item already in the list an empty cell keeps what it has. A new exam needs `name` and `country_code`, a new profession `name` and `group`, a new language `code` and `name`; empty `live` is yes and empty `popular` is no. ' +
      '`category` is a category name, `covers` separates subjects with `;`, `usual_months` takes `Mar; Sep`, month numbers or `All year`; `none` clears a category, covers or usual months.',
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
  @ApiProperty({
    example: [
      'name',
      'country_code',
      'category',
      'exam_body',
      'summary',
      'about',
      'covers',
      'usual_months',
      'live',
    ],
    description: 'Template columns, in the order of each skipped row’s values.',
  })
  columns!: string[];
  @ApiProperty({ type: [AdminSkippedRowDoc] }) skipped!: AdminSkippedRowDoc[];
}
