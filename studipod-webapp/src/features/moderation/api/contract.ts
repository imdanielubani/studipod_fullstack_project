/**
 * Moderation API for candidates (studipod-backend `/v1/moderation`): decisions StudiPod made
 * about you (warnings, messaging restrictions, suspensions, blocks), your appeals against
 * them, and what happened to the reports you sent. Every time is an ISO 8601 UTC string.
 */

export const NOTICE_KINDS = ['warn', 'restrict', 'suspend', 'block'] as const;
export type NoticeKind = (typeof NOTICE_KINDS)[number];

export const REASON_CATEGORIES = [
  'harassment',
  'offensive',
  'spam',
  'fake',
  'noShow',
  'other',
] as const;
export type ReasonCategory = (typeof REASON_CATEGORIES)[number];

export const APPEAL_STATUSES = ['waiting', 'kept', 'changed'] as const;
export type AppealStatus = (typeof APPEAL_STATUSES)[number];

export const REPORT_OUTCOMES = ['actionTaken', 'noAction'] as const;
export type ReportOutcome = (typeof REPORT_OUTCOMES)[number];

/** A decision about you. Never says who reported you or which admin decided. */
export type Notice = {
  /** The decision's id. */
  id: string;
  kind: NoticeKind;
  reasonCategory: ReasonCategory;
  createdAt: string;
  /** When a restriction ends; null otherwise. */
  endsAt: string | null;
  /** The last day to appeal. */
  appealBy: string;
  canAppeal: boolean;
  appeal: { status: AppealStatus; createdAt: string; answeredAt: string | null } | null;
  seenAt: string | null;
  /** An appeal reversed this decision. */
  isChanged: boolean;
};

/** A report you sent that StudiPod closed. */
export type ReportUpdate = { id: string; at: string; outcome: ReportOutcome };

export type AccountStanding = {
  restriction: { until: string; reasonCategory: ReasonCategory } | null;
  /** Newest first, the last 90 days. */
  notices: Notice[];
  /** The last 30 days. */
  reportUpdates: ReportUpdate[];
};

/** What an appeal link from an email shows before you sign anything. */
export type TokenDecision = {
  kind: NoticeKind;
  reasonCategory: ReasonCategory;
  createdAt: string;
  appealBy: string;
  alreadyAppealed: boolean;
  /** Where people who can't log in can contact support. */
  supportEmail: string;
};

export interface ModerationApi {
  standing(): Promise<AccountStanding>;
  markSeen(noticeId: string): Promise<void>;
  appeal(decisionId: string, message: string): Promise<Notice>;
  /** Public: no sign-in (suspended and blocked people can't sign in). */
  tokenDecision(token: string): Promise<TokenDecision>;
  /** Public: no sign-in. */
  appealWithToken(token: string, message: string): Promise<void>;
}

export const MODERATION_ERROR_CODES = {
  appealClosed: 'moderation.appeal_closed',
  alreadyAppealed: 'moderation.already_appealed',
  invalidToken: 'moderation.invalid_token',
  unavailable: 'moderation.unavailable',
} as const;

export const APPEAL_MESSAGE_MIN = 10;
export const APPEAL_MESSAGE_MAX = 1000;
