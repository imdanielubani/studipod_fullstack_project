import { HttpStatus } from '@nestjs/common';
import { COMMON_ERROR_CODES } from '../../common/exceptions/api.exception';
import type { DocumentedError } from '../../common/swagger/api-docs';
import { BILLING_ERROR_CODES as CODES } from './billing.constants';

/** Errors billing routes document (candidate and admin). */
export const BILLING_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: COMMON_ERROR_CODES.validationFailed,
    message: 'Some fields are missing or invalid.',
    when: 'A field is missing, out of range or of the wrong type.',
  },
  unauthenticated: {
    status: HttpStatus.UNAUTHORIZED,
    code: COMMON_ERROR_CODES.unauthenticated,
    message: 'Please sign in again.',
    when: 'No access token, or it expired.',
  },
  forbidden: {
    status: HttpStatus.FORBIDDEN,
    code: COMMON_ERROR_CODES.forbidden,
    message: 'You do not have permission to do this.',
    when: 'Missing billing.view (reading), plans.manage (plans) or billing.manage (other changes). `meta.required` lists them.',
    meta: { required: ['billing.manage'] },
  },
  rateLimited: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: COMMON_ERROR_CODES.rateLimited,
    message: 'Too many requests. Please wait a moment.',
    when: 'Over the rate limit.',
  },
  notConfigured: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: CODES.notConfigured,
    message: 'Payments aren’t set up yet. Please try again later.',
    when: 'STRIPE_SECRET_KEY isn’t set on the server.',
  },
  planNotFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.planNotFound,
    message: 'This plan isn’t available.',
    when: 'Unknown plan key or id.',
  },
  planNotForSale: {
    status: HttpStatus.CONFLICT,
    code: CODES.planNotForSale,
    message: 'This plan can’t be bought at the moment.',
    when: 'Hidden, Free, coming soon, without a price for the interval, or yearly billing is off.',
  },
  alreadySubscribed: {
    status: HttpStatus.CONFLICT,
    code: CODES.alreadySubscribed,
    message: 'You already have a paid plan. Manage it in Plan & billing.',
    when: 'The candidate already has an open subscription (change it in the Customer Portal).',
  },
  noCustomer: {
    status: HttpStatus.CONFLICT,
    code: CODES.noCustomer,
    message: 'There’s no payment account to manage yet.',
    when: 'The candidate never started a checkout.',
  },
  subscriptionNotFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.subscriptionNotFound,
    message: 'This subscription isn’t available.',
    when: 'Unknown subscription, or a Checkout session of someone else.',
  },
  paymentNotFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.paymentNotFound,
    message: 'This payment isn’t available.',
    when: 'Unknown payment or invoice, or one of someone else.',
  },
  overrideNotFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.overrideNotFound,
    message: 'This complimentary plan isn’t available.',
    when: 'Unknown complimentary plan.',
  },
  userNotFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.userNotFound,
    message: 'This candidate isn’t available.',
    when: 'Unknown candidate.',
  },
  invalidState: {
    status: HttpStatus.CONFLICT,
    code: CODES.invalidState,
    message: 'This subscription is already set to end.',
    when: 'The change doesn’t fit the current state (already cancelling, already ended, not refundable, already ended complimentary plan).',
  },
  refundTooLarge: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: CODES.refundTooLarge,
    message: 'The refund is more than what is left to refund on this payment.',
    when: 'The amount is over what wasn’t refunded yet. `meta.refundableCents` says how much is left.',
    meta: { refundableCents: 999 },
  },
  keyTaken: {
    status: HttpStatus.CONFLICT,
    code: CODES.keyTaken,
    message: 'Another plan already uses this key.',
    when: 'Creating a plan with a key in use.',
  },
  defaultPlan: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: CODES.defaultPlan,
    message: 'The Free plan can’t have a price.',
    when: 'Giving the default plan a price or a “coming soon” label.',
  },
  invalidOrder: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: CODES.invalidOrder,
    message: 'List every plan once, in the new order.',
    when: 'The order leaves out a plan, repeats one or names an unknown one.',
  },
  stripeFailed: {
    status: HttpStatus.BAD_GATEWAY,
    code: CODES.stripeFailed,
    message: 'Stripe didn’t accept the request. Nothing was changed; please try again.',
    when: 'Stripe refused the call or couldn’t be reached.',
  },
  webhookUnconfigured: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: CODES.webhookUnconfigured,
    message: 'Stripe webhooks aren’t set up on this server.',
    when: 'STRIPE_WEBHOOK_SECRET isn’t set.',
  },
  webhookSignature: {
    status: HttpStatus.BAD_REQUEST,
    code: CODES.webhookSignature,
    message: 'The Stripe signature doesn’t match.',
    when: 'Missing or wrong `Stripe-Signature`, or the event is more than 5 minutes old.',
  },
} as const satisfies Record<string, DocumentedError>;
