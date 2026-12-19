import { z } from 'zod';

import { ApiError, CLIENT_ERROR_CODES } from './api-error';

/** Requests that get no answer by now fail as REQUEST_TIMEOUT. */
export const DEFAULT_TIMEOUT_MS = 15_000;

const errorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.string().optional(),
    details: z.array(z.object({ field: z.string(), issue: z.string() })).optional(),
    meta: z.record(z.string(), z.unknown()).optional(),
  }),
});

type RequestOptions<T> = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /**
   * Validates `data` of the success envelope; responses are never trusted unchecked.
   * `null` for endpoints that answer without a body (202, 204).
   */
  schema: z.ZodType<T> | null;
  /** Sent as JSON; a FormData (file upload) is sent as multipart. */
  body?: unknown;
  /** Sent as `Authorization: Bearer …`. */
  accessToken?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
  /**
   * Lets the request finish after the page closes (`fetch` keepalive): for the last word
   * before leaving, such as a delete whose Undo time was cut short. Bodies are limited to
   * 64 KB by browsers.
   */
  keepalive?: boolean;
};

/**
 * Calls the Studipod REST API: sends cookies (`credentials: 'include'`) and a fresh
 * `X-Request-Id`, which the API requires on cookie-authenticated routes (CSRF protection)
 * and echoes in its logs. Every failure becomes an ApiError; `status` 0 means no response.
 */
export async function apiRequest<T>(
  baseUrl: string,
  path: string,
  {
    method = 'GET',
    schema,
    body,
    accessToken,
    signal,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    keepalive,
  }: RequestOptions<T>,
): Promise<T> {
  const timeout = AbortSignal.timeout(timeoutMs);
  const requestId = crypto.randomUUID();
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method,
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        'X-Request-Id': requestId,
        // FormData sets its own multipart Content-Type with the boundary.
        ...(body === undefined || body instanceof FormData
          ? {}
          : { 'Content-Type': 'application/json' }),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      ...(body === undefined
        ? {}
        : { body: body instanceof FormData ? body : JSON.stringify(body) }),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      ...(keepalive ? { keepalive: true } : {}),
    });
  } catch (error: unknown) {
    // A caller's own abort is not an API failure: pass it through unchanged.
    if (signal?.aborted) throw error;
    const timedOut = timeout.aborted;
    throw new ApiError({
      status: 0,
      code: timedOut ? CLIENT_ERROR_CODES.timeout : CLIENT_ERROR_CODES.network,
      message: timedOut ? 'The request timed out.' : 'Could not reach the server.',
      requestId,
    });
  }

  const payload: unknown = await response.json().catch(() => undefined);
  if (!response.ok) throw toApiError(response.status, payload, requestId);
  if (schema === null) return undefined as T;

  const parsed = z.object({ data: schema }).safeParse(payload);
  if (!parsed.success) {
    throw new ApiError({
      status: response.status,
      code: CLIENT_ERROR_CODES.invalidResponse,
      message: 'The server sent an unexpected response.',
      requestId,
    });
  }
  return parsed.data.data;
}

/**
 * Downloads a file the API serves as raw bytes (a private image), with the same headers,
 * cookies and timeout as apiRequest. Failures still arrive as the JSON error envelope and
 * become an ApiError.
 */
export async function apiBlobRequest(
  baseUrl: string,
  path: string,
  {
    accessToken,
    signal,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  }: Pick<RequestOptions<never>, 'accessToken' | 'signal' | 'timeoutMs'> = {},
): Promise<Blob> {
  const timeout = AbortSignal.timeout(timeoutMs);
  const requestId = crypto.randomUUID();
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: 'GET',
      credentials: 'include',
      headers: {
        Accept: 'image/*, application/json',
        'X-Request-Id': requestId,
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch (error: unknown) {
    if (signal?.aborted) throw error;
    const timedOut = timeout.aborted;
    throw new ApiError({
      status: 0,
      code: timedOut ? CLIENT_ERROR_CODES.timeout : CLIENT_ERROR_CODES.network,
      message: timedOut ? 'The request timed out.' : 'Could not reach the server.',
      requestId,
    });
  }
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => undefined);
    throw toApiError(response.status, payload, requestId);
  }
  return response.blob();
}

function toApiError(status: number, body: unknown, requestId: string): ApiError {
  const envelope = errorEnvelopeSchema.safeParse(body);
  if (!envelope.success) {
    return new ApiError({
      status,
      code: CLIENT_ERROR_CODES.invalidResponse,
      message: `The server answered ${status}.`,
      requestId,
    });
  }
  const { error } = envelope.data;
  return new ApiError({
    status,
    code: error.code,
    message: error.message,
    requestId: error.requestId ?? requestId,
    fieldErrors: error.details ?? [],
    meta: error.meta ?? {},
  });
}
