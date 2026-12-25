import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../common/exceptions/api.exception';
import { LEGAL_ERROR_CODES as CODES, LEGAL_RULES as RULES } from './legal.constants';

export const documentNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: COMMON_ERROR_CODES.notFound,
    message: 'We couldn’t find this document.',
  });

export const versionNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: COMMON_ERROR_CODES.notFound,
    message: 'We couldn’t find this version.',
  });

export const bodyTooLarge = (bytes: number): ApiException =>
  new ApiException({
    status: HttpStatus.PAYLOAD_TOO_LARGE,
    code: CODES.tooLarge,
    message: 'This document is too long. Keep it under 100 KB.',
    meta: { bytes, maxBytes: RULES.bodyMaxBytes },
  });

export const draftChanged = (revision: number): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.draftChanged,
    message: 'Someone else changed this draft. Reload it to see their changes.',
    meta: { revision },
  });

export const nothingToPublish = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.nothingToPublish,
    message: 'The draft is the same as the published version.',
  });

export const cannotNotify = (): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.cannotNotify,
    message: 'Candidates can only be told about changes to the Terms and the Privacy policy.',
  });

export const legalNotAllowed = (): ApiException =>
  new ApiException({
    status: HttpStatus.FORBIDDEN,
    code: COMMON_ERROR_CODES.forbidden,
    message: 'You do not have permission to do this.',
    meta: { required: ['legal.view', 'legal.manage'] },
  });
