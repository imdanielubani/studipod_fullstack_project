import { z } from 'zod';

/** The legal documents candidates can read, in the order they see them. */
export const LEGAL_KEYS = ['terms', 'privacy', 'cookies', 'community', 'acceptable-use'] as const;
export type LegalKey = (typeof LEGAL_KEYS)[number];
export const isLegalKey = (value: string): value is LegalKey =>
  (LEGAL_KEYS as readonly string[]).includes(value);

export const LEGAL_ENDPOINTS = {
  documents: '/admin/legal',
  document: (key: string) => `/admin/legal/${encodeURIComponent(key)}`,
  draft: (key: string) => `/admin/legal/${encodeURIComponent(key)}/draft`,
  publish: (key: string) => `/admin/legal/${encodeURIComponent(key)}/publish`,
  confirm: (challengeId: string) =>
    `/admin/legal/challenges/${encodeURIComponent(challengeId)}/confirm`,
  resend: (challengeId: string) =>
    `/admin/legal/challenges/${encodeURIComponent(challengeId)}/resend`,
  versions: (key: string) => `/admin/legal/${encodeURIComponent(key)}/versions`,
  version: (key: string, version: number) =>
    `/admin/legal/${encodeURIComponent(key)}/versions/${version}`,
  restore: (key: string, version: number) =>
    `/admin/legal/${encodeURIComponent(key)}/versions/${version}/restore`,
} as const;

export const LEGAL_ERROR_CODES = {
  tooLarge: 'legal.too_large',
  draftChanged: 'legal.draft_changed',
  nothingToPublish: 'legal.nothing_to_publish',
  cannotNotify: 'legal.cannot_notify',
  notFound: 'NOT_FOUND',
} as const;

/** Limits the backend enforces too. */
export const LEGAL_LIMITS = { titleMax: 120, noteMax: 500, pageSize: 10 } as const;

const iso = z.string();

export const legalSummarySchema = z.object({
  key: z.string(),
  title: z.string(),
  /** "draft" when the draft differs from what candidates read (or nothing is published). */
  status: z.enum(['published', 'draft']),
  publishedVersion: z.number().int().nullable(),
  publishedAt: iso.nullable(),
  publishedBy: z.string().nullable(),
  draftUpdatedAt: iso,
  draftUpdatedBy: z.string().nullable(),
});
export type LegalSummary = z.infer<typeof legalSummarySchema>;

export const legalVersionSchema = z.object({
  version: z.number().int(),
  title: z.string(),
  note: z.string().nullable(),
  restoredFrom: z.number().int().nullable(),
  usersNotified: z.boolean(),
  publishedAt: iso,
  publishedBy: z.string().nullable(),
  isCurrent: z.boolean(),
});
export type LegalVersion = z.infer<typeof legalVersionSchema>;

export const legalVersionDetailSchema = legalVersionSchema.extend({ body: z.string() });
export type LegalVersionDetail = z.infer<typeof legalVersionDetailSchema>;

export const legalVersionPageSchema = z.object({
  items: z.array(legalVersionSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
});
export type LegalVersionPage = z.infer<typeof legalVersionPageSchema>;

export const legalDetailSchema = legalSummarySchema.extend({
  draft: z.object({
    title: z.string(),
    body: z.string(),
    revision: z.number().int(),
    restoredFrom: z.number().int().nullable(),
  }),
  published: legalVersionDetailSchema.nullable(),
  canNotifyUsers: z.boolean(),
  maxBodyBytes: z.number().int(),
});
export type LegalDetail = z.infer<typeof legalDetailSchema>;

/** A publish waiting for the code emailed to the acting administrator. */
export const legalChallengeSchema = z.object({
  challengeId: z.string(),
  maskedEmail: z.string(),
  codeExpiresAt: iso,
  resendAvailableAt: iso,
});
export type LegalChallenge = z.infer<typeof legalChallengeSchema>;

export type SaveDraftInput = { title: string; body: string; revision: number };
export type PublishInput = { revision: number; note?: string; notifyUsers?: boolean };

export interface LegalApi {
  list(): Promise<LegalSummary[]>;
  get(key: string): Promise<LegalDetail>;
  saveDraft(key: string, input: SaveDraftInput): Promise<LegalDetail>;
  startPublish(key: string, input: PublishInput): Promise<LegalChallenge>;
  confirmPublish(challengeId: string, code: string): Promise<LegalDetail>;
  resendCode(challengeId: string): Promise<LegalChallenge>;
  versions(key: string, page: number): Promise<LegalVersionPage>;
  version(key: string, version: number): Promise<LegalVersionDetail>;
  restore(key: string, version: number, revision: number): Promise<LegalDetail>;
}
