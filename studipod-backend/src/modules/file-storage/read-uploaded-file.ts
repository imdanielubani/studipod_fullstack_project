import type { FastifyRequest } from 'fastify';

/** What a single-file multipart upload contained. */
export type UploadedFile =
  | { readonly kind: 'file'; readonly body: Buffer }
  | { readonly kind: 'missing' }
  | { readonly kind: 'too-large' };

const TOO_LARGE = 'FST_REQ_FILE_TOO_LARGE';

function errorCode(error: unknown): string | undefined {
  return error instanceof Error && 'code' in error && typeof error.code === 'string'
    ? error.code
    : undefined;
}

/**
 * Reads exactly one file from a multipart body, in field `field`, up to `maxBytes`.
 * Any other shape (no multipart, another field, a second part, a broken body) is
 * `missing`, a client error; an oversized file is `too-large`. Never throws.
 */
export async function readUploadedFile(
  request: FastifyRequest,
  field: string,
  maxBytes: number,
): Promise<UploadedFile> {
  if (!request.isMultipart()) return { kind: 'missing' };
  let body: Buffer | null = null;
  try {
    const parts = request.files({
      limits: { fileSize: maxBytes, files: 1, fields: 0, parts: 1 },
      throwFileSizeLimit: true,
    });
    for await (const part of parts) {
      if (body || part.fieldname !== field) return { kind: 'missing' };
      body = await part.toBuffer();
    }
  } catch (error: unknown) {
    return errorCode(error) === TOO_LARGE ? { kind: 'too-large' } : { kind: 'missing' };
  }
  return body ? { kind: 'file', body } : { kind: 'missing' };
}
