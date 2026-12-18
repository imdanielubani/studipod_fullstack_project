import { ApiError, CLIENT_ERROR_CODES, isApiError } from '@/lib/api/api-error';

import { FEED_ERROR_CODES, type ApiUpload, type UploadOptions } from './contract';

/**
 * Videos go from the browser straight to storage, which is much faster than through the API:
 * POST /feed/uploads/direct gives a short-lived PUT link bound to the file's type and size,
 * the file is PUT there with real progress, then POST /feed/uploads/direct/{id}/complete has
 * the API check it. If the link can't be had or the PUT fails (for example storage isn't set
 * up to accept it yet), the video goes through POST /feed/uploads as before, so uploads are
 * never worse than that.
 */

/** Video types the API accepts straight to storage. */
export const DIRECT_VIDEO_TYPES: readonly string[] = ['video/mp4', 'video/quicktime'];

/** Storage answered the PUT with something other than success. */
export const DIRECT_PUT_FAILED = 'DIRECT_UPLOAD_FAILED';

/** Videos take longer than the usual 15 seconds to send. */
const PUT_TIMEOUT_MS = 10 * 60_000;

export type DirectTicket = {
  id: string;
  uploadUrl: string;
  contentType: string;
  expiresAt: string;
};

export type DirectUploadSteps = {
  start: (
    input: { contentType: string; sizeBytes: number; fileName: string },
    signal?: AbortSignal,
  ) => Promise<DirectTicket>;
  put: (ticket: DirectTicket, file: Blob, options: UploadOptions) => Promise<void>;
  complete: (id: string, poster: Blob | undefined, signal?: AbortSignal) => Promise<ApiUpload>;
  /** POST /feed/uploads, the way that always worked. */
  throughServer: () => Promise<ApiUpload>;
};

export function canGoDirect(file: Blob): boolean {
  return DIRECT_VIDEO_TYPES.includes(file.type) && file.size > 0;
}

const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';

/**
 * Whether sending through the API instead could work: no answer, an older API without the
 * route, storage refusing the PUT, or a server problem. Not when the API said no to the
 * video itself or to the person (too large, not a video, too long, posting paused), which
 * the other way would only say again after sending the whole file.
 */
export function shouldSendThroughServer(error: unknown): boolean {
  if (isAbort(error) || !isApiError(error)) return false;
  if (error.status === 0 || error.status >= 500) return true;
  if (error.status === 404 || error.status === 405 || error.status === 429) return true;
  return (
    error.code === DIRECT_PUT_FAILED ||
    error.code === FEED_ERROR_CODES.uploadNotFound ||
    error.code === CLIENT_ERROR_CODES.invalidResponse
  );
}

/** Sends a video straight to storage, or through the API when that can't work. */
export async function uploadVideoDirect(
  file: Blob,
  name: string,
  options: UploadOptions,
  steps: DirectUploadSteps,
): Promise<ApiUpload> {
  const fallBack = (error: unknown): Promise<ApiUpload> => {
    if (!shouldSendThroughServer(error)) return Promise.reject(error);
    // The bar starts again for the second way.
    options.onProgress?.(0);
    return steps.throughServer();
  };
  let ticket: DirectTicket;
  try {
    ticket = await steps.start(
      { contentType: file.type, sizeBytes: file.size, fileName: name },
      options.signal,
    );
  } catch (error: unknown) {
    return fallBack(error);
  }
  try {
    await steps.put(ticket, file, options);
  } catch (error: unknown) {
    if (isAbort(error)) throw error;
    // Any failed PUT (often CORS, which browsers report as no answer) tries the other way.
    return fallBack(
      isApiError(error)
        ? error
        : new ApiError({ status: 0, code: DIRECT_PUT_FAILED, message: 'Upload failed.' }),
    );
  }
  options.onSent?.();
  try {
    return await steps.complete(ticket.id, options.poster, options.signal);
  } catch (error: unknown) {
    return fallBack(error);
  }
}

/**
 * PUTs the file to the presigned link with XMLHttpRequest (the only browser API with upload
 * progress). Sends no cookies or token: the link alone is the permission.
 */
export function putToStorage(
  ticket: DirectTicket,
  file: Blob,
  options: UploadOptions,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', ticket.uploadUrl);
    request.withCredentials = false;
    request.timeout = PUT_TIMEOUT_MS;
    request.setRequestHeader('Content-Type', ticket.contentType);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) options.onProgress?.(event.loaded / event.total);
    };
    const fail = (status: number, message: string) =>
      reject(new ApiError({ status, code: DIRECT_PUT_FAILED, message }));
    request.onerror = () => fail(0, 'Could not reach storage.');
    request.ontimeout = () => fail(0, 'The upload timed out.');
    request.onabort = () => reject(new DOMException('The upload was cancelled.', 'AbortError'));
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) resolve();
      else fail(request.status, `Storage answered ${request.status}.`);
    };
    if (options.signal?.aborted) {
      reject(new DOMException('The upload was cancelled.', 'AbortError'));
      return;
    }
    options.signal?.addEventListener('abort', () => request.abort(), { once: true });
    request.send(file);
  });
}
