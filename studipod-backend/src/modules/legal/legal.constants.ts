const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;

/**
 * The legal documents candidates read in Settings › Terms & privacy, in the order they are
 * listed. Keys match the webapp's addresses (`/settings/terms/<key>`, `/legal/<key>`).
 */
export const LEGAL_KEYS = ['terms', 'privacy', 'cookies', 'community', 'acceptable-use'] as const;
export type LegalKey = (typeof LEGAL_KEYS)[number];

export const isLegalKey = (value: string): value is LegalKey =>
  (LEGAL_KEYS as readonly string[]).includes(value);

/** Documents whose publish may also tell every candidate (an announcement). */
export const NOTIFIABLE_LEGAL_KEYS: ReadonlySet<LegalKey> = new Set<LegalKey>(['terms', 'privacy']);

export const LEGAL_RULES = {
  titleMax: 120,
  /** The Markdown body, in UTF-8 bytes. */
  bodyMaxBytes: 100 * 1024,
  noteMax: 500,
  pageSize: 10,
  maxPageSize: 50,
  maxPage: 1000,
  /** Public reads: browsers and proxies may keep a copy this long. */
  cacheSeconds: 60,
  staleSeconds: 300,

  // The emailed code for a publish (the same rules as the other sensitive changes).
  codeLength: 6,
  codeTtlMs: 10 * MINUTE_MS,
  resendCooldownMs: MINUTE_MS,
  maxResends: 3,
  maxCodeAttempts: 5,
  challengeTtlMs: 30 * MINUTE_MS,
} as const;

export const LEGAL_ERROR_CODES = {
  tooLarge: 'legal.too_large',
  draftChanged: 'legal.draft_changed',
  nothingToPublish: 'legal.nothing_to_publish',
  cannotNotify: 'legal.cannot_notify',
} as const;

/** Audit log event names. */
export const LEGAL_AUDIT = {
  codeSent: 'admin.legal.code_sent',
  codeFailed: 'admin.legal.code_failed',
  draftSaved: 'admin.legal.draft_saved',
  published: 'admin.legal.published',
  restored: 'admin.legal.restored',
} as const;

/** The announcement sent when "Let users know" is ticked (title ≤ 50, body ≤ 120). */
export const LEGAL_ANNOUNCEMENT: Partial<Record<LegalKey, { title: string; body: string }>> = {
  terms: {
    title: 'We’ve updated our Terms of service',
    body: 'Read what changed in Settings, Terms & privacy, Terms of service.',
  },
  privacy: {
    title: 'We’ve updated our Privacy policy',
    body: 'Read what changed in Settings, Terms & privacy, Privacy policy.',
  },
};
