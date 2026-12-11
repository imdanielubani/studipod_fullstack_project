import { isApiError } from '@/lib/api/api-error';

/** How a failed call should be presented: a specific error code, or a generic problem. */
export type AuthFailure =
  | { kind: 'network' }
  /** `reference`: a short code from the request ID, for support to find the request. */
  | { kind: 'server'; reference?: string }
  | { kind: 'code'; code: string; meta: Readonly<Record<string, unknown>> };

export function classifyAuthError(error: unknown): AuthFailure {
  if (!isApiError(error)) return { kind: 'server' };
  if (error.isNetworkError) return { kind: 'network' };
  if (error.status >= 500) return { kind: 'server', reference: errorReference(error.requestId) };
  return { kind: 'code', code: error.code, meta: error.meta };
}

/** First 8 characters of a request ID, upper case: enough for support to find it. */
export function errorReference(requestId: string | undefined): string | undefined {
  const compact = requestId?.replace(/[^a-zA-Z0-9]/g, '');
  return compact ? compact.slice(0, 8).toUpperCase() : undefined;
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
