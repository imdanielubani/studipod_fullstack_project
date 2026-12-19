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
  /** Support replied and the candidate hasn't opened the ticket since. */
  unread: boolean;
  /** The latest message or change. */
  lastActivityAt: string;
};

export type SupportTicketStatus = SupportTicket['status'];

/** One message in a ticket's conversation; internal notes never reach the candidate. */
export type SupportThreadMessage = {
  /** The first message's id is the ticket's id (the original message). */
  id: string;
  from: 'candidate' | 'support';
  /** The candidate's full name, or the support agent's display name. */
  authorName: string;
  body: string;
  hasScreenshot: boolean;
  createdAt: string;
};

/** A ticket with its conversation (opening it marks support's replies read). */
export type SupportTicketDetail = SupportTicket & {
  relatedSession: string | null;
  /** False once a resolved or closed ticket is past its reopen window. */
  canReply: boolean;
  /** True while open, waiting on the candidate or resolved. */
  canClose: boolean;
  /** Resolved or closed and still in the window: the last moment a reply reopens it. */
  reopenUntil: string | null;
  /** Oldest first. */
  thread: SupportThreadMessage[];
};

/** A reply is 1 to 2000 characters. */
export const SUPPORT_REPLY_MAX = 2000;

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
  /** A resolved or closed ticket past its 7-day window: send a new ticket instead. */
  ticketLocked: 'SUPPORT_TICKET_LOCKED',
  notFound: 'NOT_FOUND',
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
  /** How many tickets have a support reply the candidate hasn't read. */
  summary(): Promise<{ unread: number }>;
  /** A ticket and its conversation; marks support's replies read. */
  getTicket(ticketId: string): Promise<SupportTicketDetail>;
  /** Adds the candidate's reply (reopens a resolved or closed ticket within its window). */
  reply(ticketId: string, message: string): Promise<SupportTicketDetail>;
  /** Adds a JPG or PNG to the candidate's own reply, within 15 minutes of sending it. */
  attachReplyScreenshot(
    ticketId: string,
    messageId: string,
    file: File,
  ): Promise<SupportTicketDetail>;
  /** Closes the ticket (a reply within 7 days reopens it). */
  closeTicket(ticketId: string): Promise<SupportTicketDetail>;
  /** A message's screenshot, as image bytes (never a public link). */
  screenshot(ticketId: string, messageId: string): Promise<Blob>;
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
