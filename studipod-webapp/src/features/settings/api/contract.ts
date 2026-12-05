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

export interface SupportApi {
  createTicket(input: NewSupportTicket): Promise<SupportTicket>;
  /** The candidate's own tickets, newest first. */
  listTickets(): Promise<SupportTicket[]>;
  /** Adds a JPG or PNG to a ticket sent in the last 15 minutes. */
  attachScreenshot(ticketId: string, file: File): Promise<SupportTicket>;
}
