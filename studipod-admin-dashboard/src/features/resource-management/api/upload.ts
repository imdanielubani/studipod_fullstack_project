import { ApiError } from '@/services/http/api-error';

import type { UploadTicket } from './contract';

/**
 * PUTs a file to the presigned storage link with its signed content type. Uses
 * XMLHttpRequest because fetch can't report upload progress. No access token goes to
 * storage: the link itself is the permission.
 */
export function putToStorage(
  ticket: UploadTicket,
  file: Blob,
  onProgress: (fraction: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', ticket.uploadUrl);
    request.setRequestHeader('Content-Type', ticket.contentType);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total);
    };
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        onProgress(1);
        resolve();
      } else {
        reject(uploadFailed(request.status));
      }
    };
    request.onerror = () => reject(uploadFailed(0));
    request.onabort = () => reject(uploadFailed(0));
    request.send(file);
  });
}

function uploadFailed(status: number): ApiError {
  return new ApiError({
    status,
    code: 'resources.upload_failed',
    message: 'The file didn’t finish uploading. Check your connection and try again.',
  });
}
