import type { DocumentedError } from '../../../common/swagger/api-docs';
import { BILLING_DOC_ERRORS } from '../../subscriptions/billing.docs';
import { ADMIN_FEED_DOC_ERRORS } from '../feed/admin-feed.docs';

// Errors of admin Billing, for the OpenAPI document: the billing errors plus the emailed-code
// errors every console shares.

export const ADMIN_BILLING_DOC_ERRORS = {
  ...BILLING_DOC_ERRORS,
  codeIncorrect: ADMIN_FEED_DOC_ERRORS.codeIncorrect,
  codeExpired: ADMIN_FEED_DOC_ERRORS.codeExpired,
  challengeExpired: ADMIN_FEED_DOC_ERRORS.challengeExpired,
  resendTooSoon: ADMIN_FEED_DOC_ERRORS.resendTooSoon,
  accountLocked: ADMIN_FEED_DOC_ERRORS.accountLocked,
} as const satisfies Record<string, DocumentedError>;
