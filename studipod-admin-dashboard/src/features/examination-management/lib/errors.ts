import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { isApiError } from '@/services/http/api-error';

import { CATALOGUE_ERROR_CODES as CODES, inUseMetaSchema } from '../api/contract';

export type FieldErrors = Readonly<Record<string, string>>;

const VALIDATION_MESSAGE = 'Check this field and try again.';

/**
 * Field errors for a failed save: 409 CATALOGUE_DUPLICATE (on `meta.field`,
 * usually the name), 422 CATALOGUE_INVALID and 400 VALIDATION_FAILED (on
 * `details[0].field`). `aliases` maps API field names to form field names.
 * Returns null when the error is not about a field.
 */
export function fieldErrorsFrom(
  error: unknown,
  aliases: Readonly<Record<string, string>> = {},
): FieldErrors | null {
  if (!isApiError(error)) return null;
  const isDuplicate = error.code === CODES.duplicate;
  if (!isDuplicate && error.code !== CODES.invalid && error.code !== CODES.validation) return null;

  const metaField = typeof error.meta.field === 'string' ? error.meta.field : undefined;
  const apiField = (isDuplicate ? metaField : undefined) ?? error.fieldErrors[0]?.field ?? 'name';
  // "timezones[0].id" → "timezones"
  const root = apiField.split(/[.[]/)[0] ?? apiField;
  const field = aliases[root] ?? root;
  const message = error.code === CODES.validation ? VALIDATION_MESSAGE : error.message;
  return { [field]: message };
}

/** The item can't be deleted while it is used; how many candidates or professions use it. */
export function inUseFrom(error: unknown): { candidates?: number; professions?: number } | null {
  if (!isApiError(error) || error.code !== CODES.inUse) return null;
  return inUseMetaSchema.parse(error.meta);
}

/** Another administrator dealt with the request first. */
export function isAlreadyResolved(error: unknown): boolean {
  return isApiError(error) && error.code === CODES.alreadyResolved;
}

/** Toast for an action that failed for a reason the form can't show. */
export function notifyCatalogueFailure(error: unknown): void {
  if (isApiError(error) && error.code === CODES.notFound) {
    notify.error({
      id: 'catalogue-not-found',
      title: 'It isn’t there any more',
      description: 'Someone else may have just changed it. The list has been refreshed.',
    });
    return;
  }
  if (isAlreadyResolved(error)) {
    notify.warning({
      id: 'request-already-resolved',
      title: 'Already dealt with',
      description: 'Another admin resolved this request a moment ago. The list has been refreshed.',
    });
    return;
  }
  notifyRequestFailure(error);
}
