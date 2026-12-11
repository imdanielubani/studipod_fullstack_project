import type { SupportTopic } from '../lib/sample-settings';

/** A support ticket the candidate sent (studipod-backend `src/gateway/support`). */
export type SupportTicket = {
  id: string;
  /** Shown to the candidate as "ticket #1042". */
  number: number;
  topic: SupportTopic;
  subject: string;
  status: 'open' | 'awaiting-candidate' | 'resolved' | 'closed';
  hasScreenshot: boolean;
  createdAt: string;
};

export type NewSupportTicket = {
  topic: SupportTopic;
  subject: string;
  message: string;
  /** The session the problem is about, as the candidate saw it. */
  relatedSession?: string;
  /** Lets support see the browser and device the message was sent from. */
  includeDeviceDetails: boolean;
};

export const SUPPORT_ERROR_CODES = {
  unavailable: 'SUPPORT_UNAVAILABLE',
  screenshotTooLarge: 'SCREENSHOT_TOO_LARGE',
  screenshotUnsupportedType: 'SCREENSHOT_UNSUPPORTED_TYPE',
  screenshotNotAllowed: 'SCREENSHOT_NOT_ALLOWED',
} as const;

/**
 * The support address and Contact Center number candidate emails show
 * (studipod-backend `GET /support/contact`). Set on the admin dashboard in
 * Settings › Email templates; either may be empty when hidden there.
 */
export type SupportContact = {
  supportEmail: string;
  phoneLabel: string;
  phone: string;
};

export interface SupportApi {
  /** Where else candidates can reach support. */
  contactDetails(): Promise<SupportContact>;
  createTicket(input: NewSupportTicket): Promise<SupportTicket>;
  /** The candidate's own tickets, newest first. */
  listTickets(): Promise<SupportTicket[]>;
  /** Adds a JPG or PNG to a ticket sent in the last 15 minutes. */
  attachScreenshot(ticketId: string, file: File): Promise<SupportTicket>;
}

/** Why the candidate wants to leave (studipod-backend `src/modules/users/account-deactivation.ts`). */
export const DEACTIVATION_REASONS = [
  'passed-exam',
  'not-useful',
  'privacy',
  'taking-a-break',
  'other',
] as const;
export type DeactivationReason = (typeof DEACTIVATION_REASONS)[number];

export const DEACTIVATION_DETAILS_MAX = 1000;
/** StudiPod answers within this many days. */
export const DEACTIVATION_ANSWER_DAYS = 30;
/** A closed account is erased this many days later; logging in before then reopens it. */
export const DEACTIVATION_ERASE_DAYS = 30;

/**
 * Settings › Delete account: candidates ask, and StudiPod answers within 30 days
 * (studipod-backend `src/gateway/account-deactivation`).
 */
export type DeactivationRequest = {
  /** none: never asked or cancelled. pending: waiting. declined: StudiPod kept the account. */
  status: 'none' | 'pending' | 'declined';
  /** Asking needs the password; false for accounts that only use Google or Apple. */
  needsPassword: boolean;
  reason?: DeactivationReason;
  details?: string | null;
  requestedAt?: string;
  /** StudiPod answers by then. */
  answerBy?: string;
  decidedAt?: string | null;
  /** Only when declined: what StudiPod said (also emailed). */
  declineMessage?: string | null;
};

export type NewDeactivationRequest = {
  reason: DeactivationReason;
  details?: string;
  password?: string;
};

export const DEACTIVATION_ERROR_CODES = {
  unavailable: 'DEACTIVATION_UNAVAILABLE',
  alreadyRequested: 'DEACTIVATION_ALREADY_REQUESTED',
  passwordIncorrect: 'PASSWORD_INCORRECT',
  accountLocked: 'ACCOUNT_LOCKED',
} as const;

export interface DeactivationApi {
  current(): Promise<DeactivationRequest>;
  request(input: NewDeactivationRequest): Promise<DeactivationRequest>;
  /** Withdraws a waiting request. */
  cancel(): Promise<void>;
}
