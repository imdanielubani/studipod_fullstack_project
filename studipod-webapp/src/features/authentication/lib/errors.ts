import { isApiError } from '@/lib/api/api-error';

/** How a failed call should be presented: a specific error code, or a generic problem. */
export type AuthFailure =
  | { kind: 'network' }
  | { kind: 'server' }
  | { kind: 'code'; code: string; meta: Readonly<Record<string, unknown>> };

export function classifyAuthError(error: unknown): AuthFailure {
  if (!isApiError(error)) return { kind: 'server' };
  if (error.isNetworkError) return { kind: 'network' };
  if (error.status >= 500) return { kind: 'server' };
  return { kind: 'code', code: error.code, meta: error.meta };
}

/** Reads a string field from error meta, if present. */
export function metaString(meta: Readonly<Record<string, unknown>>, field: string): string | null {
  const value = meta[field];
  return typeof value === 'string' ? value : null;
}

/** Reads a number field from error meta, if present. */
export function metaNumber(meta: Readonly<Record<string, unknown>>, field: string): number | null {
  const value = meta[field];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** True for aborts we caused ourselves (Cancel on the SSO screen, unmount). */
export function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}
