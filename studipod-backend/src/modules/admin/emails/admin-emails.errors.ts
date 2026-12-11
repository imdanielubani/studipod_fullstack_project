import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../../common/exceptions/api.exception';
import type { CopyProblem } from '../../email/content/template-registry';
import type { EmailImageProblem } from '../../file-storage/email-image';
import { ADMIN_EMAILS_ERROR_CODES as CODES, EMAIL_IMAGE_FIELD } from './admin-emails.constants';

export const templateNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: COMMON_ERROR_CODES.notFound,
    message: 'We couldn’t find this email.',
  });

export const audienceNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: COMMON_ERROR_CODES.notFound,
    message: 'Choose candidate or staff emails.',
  });

const COPY_MESSAGES: Record<CopyProblem['problem'], string> = {
  UNKNOWN_FIELD: 'This email doesn’t have that field.',
  REQUIRED: 'This field can’t be empty.',
  TOO_LONG: 'This field is too long.',
  UNKNOWN_VARIABLE: 'This placeholder isn’t available in this email.',
};

export const templateInvalid = (problem: CopyProblem): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.templateInvalid,
    message: COPY_MESSAGES[problem.problem],
    meta: { ...problem },
  });

export const imageMissing = (): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.imageMissing,
    message: `Send one image file in the "${EMAIL_IMAGE_FIELD}" field of a multipart/form-data request.`,
  });

export const imageTooLarge = (maxBytes: number): ApiException =>
  new ApiException({
    status: HttpStatus.PAYLOAD_TOO_LARGE,
    code: CODES.imageTooLarge,
    message: 'This image is too large.',
    meta: { maxBytes },
  });

const IMAGE_MESSAGES: Record<EmailImageProblem, string> = {
  NOT_AN_IMAGE: 'This file is not an image we can read.',
  UNSUPPORTED_FORMAT: 'Use a PNG, JPG or WebP image.',
  TOO_SMALL: 'This image is too small.',
};

export const imageInvalid = (
  problem: EmailImageProblem,
  minimum: { minWidth: number; minHeight: number },
): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.imageInvalid,
    message: IMAGE_MESSAGES[problem],
    meta: { problem, ...(problem === 'TOO_SMALL' ? minimum : {}) },
  });

export const storageUnavailable = (): ApiException =>
  new ApiException({
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: CODES.storageUnavailable,
    message: 'Image uploads are not available right now.',
  });

export const testNotSent = (): ApiException =>
  new ApiException({
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: CODES.testNotSent,
    message: 'We couldn’t send the test email. Try again in a few minutes.',
  });
