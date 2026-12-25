import { createHash } from 'node:crypto';
import {
  LEGAL_KEYS,
  NOTIFIABLE_LEGAL_KEYS,
  LEGAL_RULES as RULES,
  type LegalKey,
} from './legal.constants';

// The shapes Legal documents answers with, and the small rules they share.

/** A published document in the public list. */
export interface LegalSummaryView {
  readonly key: string;
  readonly title: string;
  readonly version: number;
  readonly publishedAt: string;
}

/** A published document with its Markdown text. */
export interface LegalDocumentView extends LegalSummaryView {
  readonly body: string;
}

export type LegalStatus = 'published' | 'draft';

/** A row of Admin & Security › Legal documents. */
export interface AdminLegalSummaryView {
  readonly key: string;
  /** The draft's title (what the next publish will use). */
  readonly title: string;
  /** "draft" when the draft differs from what candidates read (or nothing is published). */
  readonly status: LegalStatus;
  readonly publishedVersion: number | null;
  readonly publishedAt: string | null;
  readonly publishedBy: string | null;
  readonly draftUpdatedAt: string;
  /** Full name of who last changed the draft; null for the starting text. */
  readonly draftUpdatedBy: string | null;
}

export interface AdminLegalDetailView extends AdminLegalSummaryView {
  readonly draft: {
    readonly title: string;
    readonly body: string;
    /** Send it back when saving or publishing, so nobody's changes are lost. */
    readonly revision: number;
    readonly restoredFrom: number | null;
  };
  readonly published: LegalVersionDetailView | null;
  /** Terms and Privacy may tell every candidate when published. */
  readonly canNotifyUsers: boolean;
  readonly maxBodyBytes: number;
}

export interface LegalVersionView {
  readonly version: number;
  readonly title: string;
  readonly note: string | null;
  readonly restoredFrom: number | null;
  readonly usersNotified: boolean;
  readonly publishedAt: string;
  /** Full name; null for the starting text and removed administrators. */
  readonly publishedBy: string | null;
  /** What candidates read now. */
  readonly isCurrent: boolean;
}

export interface LegalVersionDetailView extends LegalVersionView {
  readonly body: string;
}

export interface LegalVersionPage {
  readonly items: LegalVersionView[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

export interface NamedAdmin {
  readonly firstName: string;
  readonly lastName: string;
}

export interface VersionRow {
  readonly version: number;
  readonly title: string;
  readonly body: string;
  readonly note: string | null;
  readonly restoredFrom: number | null;
  readonly usersNotified: boolean;
  readonly publishedAt: Date;
  readonly publishedBy: NamedAdmin | null;
}

export interface DocumentRow {
  readonly key: string;
  readonly draftTitle: string;
  readonly draftBody: string;
  readonly draftRevision: number;
  readonly draftRestoredFrom: number | null;
  readonly draftUpdatedAt: Date;
  readonly draftUpdatedBy: NamedAdmin | null;
  /** The newest version only (or none). */
  readonly versions: readonly VersionRow[];
}

export const fullName = (admin: NamedAdmin | null): string | null =>
  admin ? `${admin.firstName} ${admin.lastName}`.trim() : null;

/** Documents in the order candidates see them. */
export const legalOrder = (key: string): number => LEGAL_KEYS.indexOf(key as LegalKey);

export const bodyBytes = (body: string): number => Buffer.byteLength(body, 'utf8');

/** Line endings are kept as "\n" and trailing spaces at the end of the text dropped. */
export const normaliseBody = (body: string): string => body.replace(/\r\n?/g, '\n').trimEnd();

export function versionView(row: VersionRow, currentVersion: number | null): LegalVersionView {
  return {
    version: row.version,
    title: row.title,
    note: row.note,
    restoredFrom: row.restoredFrom,
    usersNotified: row.usersNotified,
    publishedAt: row.publishedAt.toISOString(),
    publishedBy: fullName(row.publishedBy),
    isCurrent: row.version === currentVersion,
  };
}

export function versionDetailView(
  row: VersionRow,
  currentVersion: number | null,
): LegalVersionDetailView {
  return { ...versionView(row, currentVersion), body: row.body };
}

export function adminSummary(row: DocumentRow): AdminLegalSummaryView {
  const latest = row.versions[0] ?? null;
  const same = latest !== null && latest.title === row.draftTitle && latest.body === row.draftBody;
  return {
    key: row.key,
    title: row.draftTitle,
    status: same ? 'published' : 'draft',
    publishedVersion: latest?.version ?? null,
    publishedAt: latest?.publishedAt.toISOString() ?? null,
    publishedBy: fullName(latest?.publishedBy ?? null),
    draftUpdatedAt: row.draftUpdatedAt.toISOString(),
    draftUpdatedBy: fullName(row.draftUpdatedBy),
  };
}

export function adminDetail(row: DocumentRow): AdminLegalDetailView {
  const latest = row.versions[0] ?? null;
  return {
    ...adminSummary(row),
    draft: {
      title: row.draftTitle,
      body: row.draftBody,
      revision: row.draftRevision,
      restoredFrom: row.draftRestoredFrom,
    },
    published: latest ? versionDetailView(latest, latest.version) : null,
    canNotifyUsers: NOTIFIABLE_LEGAL_KEYS.has(row.key as LegalKey),
    maxBodyBytes: RULES.bodyMaxBytes,
  };
}

/** A weak validator for what a public read returns: changes whenever a version is added. */
export function etagOf(parts: readonly string[]): string {
  const hash = createHash('sha256').update(parts.join('|')).digest('base64url').slice(0, 22);
  return `W/"${hash}"`;
}

/** True when an If-None-Match header names this validator (or "*"). */
export function matchesEtag(header: string | string[] | undefined, etag: string): boolean {
  const value = Array.isArray(header) ? header.join(',') : header;
  if (!value) return false;
  const bare = etag.replace(/^W\//, '');
  return value
    .split(',')
    .map((tag) => tag.trim())
    .some((tag) => tag === '*' || tag.replace(/^W\//, '') === bare);
}
