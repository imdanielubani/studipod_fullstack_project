import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { ApiError } from './api-error';
import { createHttpClient, fileNameFromDisposition, registerAuthBridge } from './http-client';

const BASE_URL = 'https://api.example.test/api/v1/';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('createHttpClient', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    registerAuthBridge(null);
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it('unwraps and validates the data envelope', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { data: { id: 'a1' } }));
    const http = createHttpClient(BASE_URL);

    const result = await http.request('/admin/things', { schema: z.object({ id: z.string() }) });

    expect(result).toEqual({ id: 'a1' });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://api.example.test/api/v1/admin/things');
    expect(init?.credentials).toBe('include');
    expect(new Headers(init?.headers).get('X-Request-Id')).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('maps the error envelope to an ApiError with code and meta', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(401, {
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Incorrect email or password.',
          meta: { attemptsRemaining: 2 },
          requestId: 'req_1',
        },
      }),
    );
    const http = createHttpClient(BASE_URL);

    const error = await http.request('admin/auth/sign-in', { method: 'POST' }).catch((e) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 401,
      code: 'INVALID_CREDENTIALS',
      requestId: 'req_1',
      meta: { attemptsRemaining: 2 },
    });
    expect((error as ApiError).isRetryable).toBe(false);
  });

  it('reports an unreachable server as a retryable network error', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const http = createHttpClient(BASE_URL);

    const error = (await http.request('health').catch((e) => e)) as ApiError;

    expect(error.code).toBe('NETWORK_ERROR');
    expect(error.isNetworkError).toBe(true);
    expect(error.isRetryable).toBe(true);
  });

  it('rejects a success response that does not match the schema', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { data: { id: 42 } }));
    const http = createHttpClient(BASE_URL);

    const error = (await http
      .request('admin/things', { schema: z.object({ id: z.string() }) })
      .catch((e) => e)) as ApiError;

    expect(error.code).toBe('INVALID_RESPONSE');
  });

  it('refreshes once on 401 and retries with the new token', async () => {
    const refreshAccessToken = vi.fn().mockResolvedValue('new-token');
    const onAuthenticationLost = vi.fn();
    registerAuthBridge({
      getAccessToken: () => 'old-token',
      refreshAccessToken,
      onAuthenticationLost,
    });
    fetchMock
      .mockResolvedValueOnce(jsonResponse(401, { error: { code: 'UNAUTHENTICATED', message: '' } }))
      .mockResolvedValueOnce(jsonResponse(200, { data: { ok: true } }));
    const http = createHttpClient(BASE_URL);

    const result = await http.request('admin/me', {
      authenticated: true,
      schema: z.object({ ok: z.boolean() }),
    });

    expect(result).toEqual({ ok: true });
    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    const retryHeaders = new Headers(fetchMock.mock.calls[1]?.[1]?.headers);
    expect(retryHeaders.get('Authorization')).toBe('Bearer new-token');
    expect(onAuthenticationLost).not.toHaveBeenCalled();
  });

  it('ends the session when the refresh fails', async () => {
    const onAuthenticationLost = vi.fn();
    registerAuthBridge({
      getAccessToken: () => 'old-token',
      refreshAccessToken: vi.fn().mockResolvedValue(null),
      onAuthenticationLost,
    });
    fetchMock.mockResolvedValueOnce(
      jsonResponse(401, { error: { code: 'UNAUTHENTICATED', message: '' } }),
    );
    const http = createHttpClient(BASE_URL);

    const error = (await http
      .request('admin/me', { authenticated: true })
      .catch((e) => e)) as ApiError;

    expect(error.status).toBe(401);
    expect(onAuthenticationLost).toHaveBeenCalledTimes(1);
  });

  it('sends FormData as multipart, without a JSON Content-Type', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { data: { id: 'a1' } }));
    const form = new FormData();
    form.append('photo', new File(['x'], 'me.jpg', { type: 'image/jpeg' }));

    await createHttpClient(BASE_URL).request('admin/me/photo', {
      method: 'PUT',
      body: form,
      schema: z.object({ id: z.string() }),
    });

    const [, init] = fetchMock.mock.calls[0] ?? [];
    expect(init?.body).toBe(form);
    expect(new Headers(init?.headers).has('Content-Type')).toBe(false);
  });

  it('never attaches a token to unauthenticated requests', async () => {
    registerAuthBridge({
      getAccessToken: () => 'secret-token',
      refreshAccessToken: vi.fn(),
      onAuthenticationLost: vi.fn(),
    });
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const http = createHttpClient(BASE_URL);

    await http.request('admin/auth/password/forgot', { method: 'POST', body: { email: 'a' } });

    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).has('Authorization')).toBe(false);
  });

  it('returns plain text for text requests and still maps errors', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('Sender,Recipient\r\nSarah Okafor,Chidi Nwosu', {
        status: 200,
        headers: { 'Content-Type': 'text/csv' },
      }),
    );
    const http = createHttpClient(BASE_URL);

    const text = await http.requestText('/admin/export');

    expect(text).toBe('Sender,Recipient\r\nSarah Okafor,Chidi Nwosu');
    const [, init] = fetchMock.mock.calls[0] ?? [];
    expect(new Headers(init?.headers).get('Accept')).toBe('text/csv, text/plain');

    fetchMock.mockResolvedValueOnce(
      jsonResponse(403, { error: { code: 'FORBIDDEN', message: 'No access.' } }),
    );
    await expect(http.requestText('/admin/export')).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
    });
  });

  it('returns text with the response headers for downloads and still maps errors', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('Time (UTC),Administrator\r\n', {
        status: 200,
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': 'attachment; filename="audit-log.csv"',
          'X-Total-Rows': '12000',
          'X-Truncated': 'true',
        },
      }),
    );
    const http = createHttpClient(BASE_URL);

    const file = await http.requestTextDownload('/admin/audit-logs/export');

    expect(file.text).toBe('Time (UTC),Administrator\r\n');
    expect(file.headers.get('X-Total-Rows')).toBe('12000');
    expect(file.headers.get('X-Truncated')).toBe('true');
    expect(fileNameFromDisposition(file.headers.get('Content-Disposition'))).toBe('audit-log.csv');
    const [, init] = fetchMock.mock.calls[0] ?? [];
    expect(new Headers(init?.headers).get('Accept')).toBe('text/csv, text/plain');

    fetchMock.mockResolvedValueOnce(
      jsonResponse(429, { error: { code: 'RATE_LIMITED', message: 'Slow down.' } }),
    );
    await expect(http.requestTextDownload('/admin/audit-logs/export')).rejects.toMatchObject({
      status: 429,
      code: 'RATE_LIMITED',
    });
  });

  it('reads the file name from Content-Disposition', () => {
    expect(fileNameFromDisposition(null)).toBeNull();
    expect(fileNameFromDisposition('attachment')).toBeNull();
    expect(fileNameFromDisposition('attachment; filename=report.csv')).toBe('report.csv');
    expect(fileNameFromDisposition('attachment; filename="../../etc/log.csv"')).toBe('log.csv');
    expect(
      fileNameFromDisposition(
        `attachment; filename="plain.csv"; filename*=UTF-8''r%C3%A9sum%C3%A9.csv`,
      ),
    ).toBe('résumé.csv');
    expect(fileNameFromDisposition(`attachment; filename*=UTF-8''%E0%A4%A`)).toBeNull();
  });

  it('returns raw bytes for a blob request and maps errors', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(new Uint8Array([137, 80, 78, 71]), {
        status: 200,
        headers: { 'Content-Type': 'image/png' },
      }),
    );
    const http = createHttpClient(BASE_URL);

    const blob = await http.requestBlob('/admin/screenshot');

    expect(blob.size).toBe(4);
    const [, init] = fetchMock.mock.calls[0] ?? [];
    expect(new Headers(init?.headers).get('Accept')).toBe('image/*, application/octet-stream');

    fetchMock.mockResolvedValueOnce(
      jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'No screenshot.' } }),
    );
    await expect(http.requestBlob('/admin/screenshot')).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });
  });
});
