import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../common/exceptions/api.exception';
import { ONBOARDING_ERROR_CODES as CODES, type StepId } from './onboarding.constants';

/** An answer that passed the shape checks but is not valid (unknown ID, wrong region…). */
export const invalidAnswer = (field: string, issue: string): ApiException =>
  new ApiException({
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: CODES.invalidAnswer,
    message: 'This answer can’t be saved. Check it and try again.',
    details: [{ field, issue }],
  });

export const onboardingIncomplete = (missingSteps: readonly StepId[]): ApiException =>
  new ApiException({
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: CODES.incomplete,
    message: 'Answer the required steps before finishing.',
    meta: { missingSteps },
  });

/** A step after Where you are or Your exam, saved or skipped before they were answered. */
export const requiredStepsFirst = (missingSteps: readonly StepId[]): ApiException =>
  new ApiException({
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: CODES.incomplete,
    message: 'Answer the required steps first.',
    meta: { missingSteps },
  });

export const photoTooLarge = (maxBytes: number): ApiException =>
  new ApiException({
    status: HttpStatus.PAYLOAD_TOO_LARGE,
    code: CODES.photoTooLarge,
    message: 'That photo is too large. Choose one of 5 MB or less.',
    meta: { maxBytes },
  });

export const photoUnsupported = (): ApiException =>
  new ApiException({
    status: HttpStatus.UNSUPPORTED_MEDIA_TYPE,
    code: CODES.photoUnsupported,
    message: 'Choose a JPG or PNG photo.',
  });

export const photoTooSmall = (minDimension: number): ApiException =>
  new ApiException({
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: CODES.photoTooSmall,
    message: `Choose a photo at least ${minDimension} × ${minDimension} pixels.`,
    meta: { minDimension },
  });
