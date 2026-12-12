/** Find partners in the webapp. Limits the admin can change live in Matching › Configuration. */
export const PARTNERS_RULES = {
  /** Most cards one Discover page may ask for. */
  maxPageSize: 50,
  searchMaxLength: 100,
  reportDetailsMax: 500,
  /** The note column holds at most this; the admin limit is lower or equal. */
  noteColumnMax: 1000,
} as const;

export const BLOCK_SOURCES = ['partners', 'discover', 'profile', 'messages', 'requests'] as const;
export type BlockSource = (typeof BLOCK_SOURCES)[number];

export const REPORT_REASONS = [
  'offensive',
  'harassment',
  'no-show',
  'fake',
  'spam',
  'other',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_REASON_TO_DB = {
  offensive: 'OFFENSIVE',
  harassment: 'HARASSMENT',
  'no-show': 'NO_SHOW',
  fake: 'FAKE',
  spam: 'SPAM',
  other: 'OTHER',
} as const satisfies Record<ReportReason, string>;

export const PARTNERS_ERROR_CODES = {
  emailNotVerified: 'EMAIL_NOT_VERIFIED',
  limitReached: 'REQUEST_LIMIT_REACHED',
  alreadyConnected: 'ALREADY_CONNECTED',
  alreadyRequested: 'ALREADY_REQUESTED',
  cooldown: 'REQUEST_COOLDOWN',
  partnerNotFound: 'PARTNER_NOT_FOUND',
  requestNotFound: 'REQUEST_NOT_FOUND',
  requestNotPending: 'REQUEST_NOT_PENDING',
} as const;
