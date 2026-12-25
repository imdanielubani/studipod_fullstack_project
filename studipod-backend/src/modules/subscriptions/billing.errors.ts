import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../common/exceptions/api.exception';
import { BILLING_ERROR_CODES as CODES } from './billing.constants';

const error = (status: number, code: string, message: string, meta?: Record<string, unknown>) =>
  new ApiException({ status, code, message, ...(meta ? { meta } : {}) });

export const paymentsNotSetUp = (): ApiException =>
  error(
    HttpStatus.SERVICE_UNAVAILABLE,
    CODES.notConfigured,
    'Payments aren’t set up yet. Please try again later.',
  );

export const planNotFound = (): ApiException =>
  error(HttpStatus.NOT_FOUND, CODES.planNotFound, 'This plan isn’t available.');

export const planNotForSale = (): ApiException =>
  error(HttpStatus.CONFLICT, CODES.planNotForSale, 'This plan can’t be bought at the moment.');

export const alreadySubscribed = (): ApiException =>
  error(
    HttpStatus.CONFLICT,
    CODES.alreadySubscribed,
    'You already have a paid plan. Manage it in Plan & billing.',
  );

export const noCustomer = (): ApiException =>
  error(HttpStatus.CONFLICT, CODES.noCustomer, 'There’s no payment account to manage yet.');

export const subscriptionNotFound = (): ApiException =>
  error(HttpStatus.NOT_FOUND, CODES.subscriptionNotFound, 'This subscription isn’t available.');

export const paymentNotFound = (): ApiException =>
  error(HttpStatus.NOT_FOUND, CODES.paymentNotFound, 'This payment isn’t available.');

export const overrideNotFound = (): ApiException =>
  error(HttpStatus.NOT_FOUND, CODES.overrideNotFound, 'This complimentary plan isn’t available.');

export const billingUserNotFound = (): ApiException =>
  error(HttpStatus.NOT_FOUND, CODES.userNotFound, 'This candidate isn’t available.');

export const invalidBillingState = (message: string): ApiException =>
  error(HttpStatus.CONFLICT, CODES.invalidState, message);

export const refundTooLarge = (refundableCents: number): ApiException =>
  error(
    HttpStatus.UNPROCESSABLE_ENTITY,
    CODES.refundTooLarge,
    'The refund is more than what is left to refund on this payment.',
    { refundableCents },
  );

export const planKeyTaken = (): ApiException =>
  error(HttpStatus.CONFLICT, CODES.keyTaken, 'Another plan already uses this key.');

export const defaultPlanRule = (message: string): ApiException =>
  error(HttpStatus.UNPROCESSABLE_ENTITY, CODES.defaultPlan, message);

export const invalidPlanOrder = (): ApiException =>
  error(
    HttpStatus.UNPROCESSABLE_ENTITY,
    CODES.invalidOrder,
    'List every plan once, in the new order.',
  );

export const stripeFailed = (): ApiException =>
  error(
    HttpStatus.BAD_GATEWAY,
    CODES.stripeFailed,
    'Stripe didn’t accept the request. Nothing was changed; please try again.',
  );
