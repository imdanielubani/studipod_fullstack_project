import { Injectable, type PipeTransform } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  VALIDATION_OPTIONS,
  validationFailed,
} from '../../../../../common/pipes/create-validation-pipe';
import type { ImportRowInput } from '../catalogue-import-rules';
import { AdminRunImportDto } from './admin-catalogue-import.dto';

/** The import body as the controller receives it, so the global pipe leaves it to ImportBodyPipe. */
export interface ImportBody {
  list: AdminRunImportDto['list'];
  fileName: string;
  rows: ImportRowInput[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Validates POST /admin/catalogue/imports with the same rules and errors as the global
 * pipe, without class-transformer copying every row: that copy took 2.5 seconds for
 * 50,000 rows. The rows are checked in one pass by ImportRowsConstraint instead.
 */
@Injectable()
export class ImportBodyPipe implements PipeTransform<unknown, Promise<ImportBody>> {
  async transform(value: unknown): Promise<ImportBody> {
    const { rows, ...rest } = isRecord(value) ? value : {};
    const body = plainToInstance(AdminRunImportDto, rest);
    body.rows = rows as ImportRowInput[];
    const errors = await validate(body, VALIDATION_OPTIONS);
    if (errors.length > 0) throw validationFailed(errors);
    return body;
  }
}
