/** Field limits of Help › Contact support (the webapp checks the same ones). */
export const SUPPORT_RULES = {
  subjectMax: 120,
  messageMax: 2000,
  relatedSessionMax: 200,
  /** Most tickets returned by “My tickets”, newest first. */
  listLimit: 50,
} as const;

/** Multipart field that carries the screenshot. */
export const SCREENSHOT_FIELD = 'screenshot';

export const SUPPORT_ERROR_CODES = {
  screenshotTooLarge: 'SCREENSHOT_TOO_LARGE',
  screenshotUnsupported: 'SCREENSHOT_UNSUPPORTED_TYPE',
  screenshotNotAllowed: 'SCREENSHOT_NOT_ALLOWED',
  ticketLocked: 'SUPPORT_TICKET_LOCKED',
} as const;
