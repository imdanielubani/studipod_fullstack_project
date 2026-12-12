import type { FastifyRequest } from 'fastify';

/** The text fields a file message may carry next to its file. */
export const MESSAGE_UPLOAD_FIELDS = ['text', 'replyToId'] as const;
type UploadField = (typeof MESSAGE_UPLOAD_FIELDS)[number];

/** What a file message's multipart body contained. */
export type MessageUpload =
  | {
      readonly kind: 'file';
      readonly body: Buffer;
      /** As the browser named it; never trusted (see cleanFileName). */
      readonly fileName: string | undefined;
      readonly fields: Partial<Record<UploadField, string>>;
    }
  | { readonly kind: 'missing' }
  | { readonly kind: 'too-large' };

const TOO_LARGE = 'FST_REQ_FILE_TOO_LARGE';
/** 2000 characters of text, at up to 4 bytes each, with room to spare. */
const MAX_FIELD_BYTES = 16 * 1024;

function errorCode(error: unknown): string | undefined {
  return error instanceof Error && 'code' in error && typeof error.code === 'string'
    ? error.code
    : undefined;
}

function isUploadField(name: string): name is UploadField {
  return (MESSAGE_UPLOAD_FIELDS as readonly string[]).includes(name);
}

/**
 * Reads a file message: exactly one file in `file`, and optionally `text` and `replyToId`,
 * in any order. Anything else (no multipart, another field, a field twice, a second file, a
 * broken body) is `missing`; a file over `maxBytes` is `too-large`. Never throws.
 */
export async function readMessageUpload(
  request: FastifyRequest,
  maxBytes: number,
): Promise<MessageUpload> {
  if (!request.isMultipart()) return { kind: 'missing' };
  let file: { body: Buffer; fileName: string | undefined } | null = null;
  const fields: Partial<Record<UploadField, string>> = {};
  let isBroken = false;
  try {
    const parts = request.parts({
      limits: {
        fileSize: maxBytes,
        files: 1,
        fields: MESSAGE_UPLOAD_FIELDS.length,
        parts: MESSAGE_UPLOAD_FIELDS.length + 1,
        fieldSize: MAX_FIELD_BYTES,
      },
      // An oversized file throws FST_REQ_FILE_TOO_LARGE (the plugin's default).
    });
    // The whole body is read even after a bad part, so the connection stays usable.
    for await (const part of parts) {
      if (part.type === 'file') {
        if (file || part.fieldname !== 'file') {
          isBroken = true;
          part.file.resume();
          continue;
        }
        file = { body: await part.toBuffer(), fileName: part.filename || undefined };
        continue;
      }
      const name = part.fieldname;
      if (!isUploadField(name) || name in fields || typeof part.value !== 'string') {
        isBroken = true;
        continue;
      }
      fields[name] = part.value;
    }
  } catch (error: unknown) {
    return errorCode(error) === TOO_LARGE ? { kind: 'too-large' } : { kind: 'missing' };
  }
  if (isBroken || !file || file.body.length === 0) return { kind: 'missing' };
  return { kind: 'file', ...file, fields };
}
