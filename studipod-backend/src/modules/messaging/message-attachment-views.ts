import type { ObjectStorage, SignedLink } from '../../integrations/cloudflare-r2/object-storage';
import type { AttachmentKind } from './messaging.constants';

// How a message's file is shown: to the two people in Messages, and to Moderation.

/** What a quote or a list preview says about a file: its kind and name. */
export interface FileSummaryView {
  readonly kind: AttachmentKind;
  readonly name: string;
}

/**
 * The file a message carries. `url` is a short-lived signed link (null when file storage
 * isn't set up); load the message again for a new one after `urlExpiresAt`.
 */
export interface AttachmentView extends FileSummaryView {
  readonly contentType: string;
  readonly sizeBytes: number;
  readonly width: number | null;
  readonly height: number | null;
  readonly url: string | null;
  /** The same file as a download, saved under its name. */
  readonly downloadUrl: string | null;
  readonly urlExpiresAt: string | null;
}

export interface AttachmentRow {
  readonly messageId: string;
  readonly storageKey: string;
  readonly kind: string;
  readonly contentType: string;
  readonly fileName: string;
  readonly sizeBytes: number;
  readonly width: number | null;
  readonly height: number | null;
}

export const ATTACHMENT_SELECT = {
  messageId: true,
  storageKey: true,
  kind: true,
  contentType: true,
  fileName: true,
  sizeBytes: true,
  width: true,
  height: true,
} as const;

export function fileSummary(row: { kind: string; fileName: string }): FileSummaryView {
  return { kind: row.kind as AttachmentKind, name: row.fileName };
}

export function attachmentView(row: AttachmentRow, link: SignedLink | null): AttachmentView {
  return {
    ...fileSummary(row),
    contentType: row.contentType,
    sizeBytes: row.sizeBytes,
    width: row.width,
    height: row.height,
    url: link?.url ?? null,
    downloadUrl: link?.downloadUrl ?? null,
    urlExpiresAt: link?.expiresAt.toISOString() ?? null,
  };
}

/** Signed links for these files; none when private storage isn't set up. */
export async function signedLinks(
  storage: ObjectStorage,
  rows: readonly AttachmentRow[],
  now: Date = new Date(),
): Promise<Map<string, SignedLink>> {
  if (rows.length === 0 || !storage.isPrivateConfigured()) return new Map();
  const links = await Promise.all(
    rows.map(async (row) => {
      const link = await storage.signedPrivateUrl(
        row.storageKey,
        { fileName: row.fileName, contentType: row.contentType },
        now,
      );
      return [row.messageId, link] as const;
    }),
  );
  return new Map(links);
}
