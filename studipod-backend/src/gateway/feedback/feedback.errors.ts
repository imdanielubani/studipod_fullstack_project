import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../common/exceptions/api.exception';
import { FEEDBACK_ERROR_CODES as CODES } from '../../modules/feedback/feedback.constants';

export const feedbackNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'You haven’t given feedback on this session yet.',
  });

export const feedbackUnavailable = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.unavailable,
    message: 'You can give feedback once a session you took part in has finished.',
  });

export const feedbackClosed = (closesAt: Date): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.closed,
    message: 'Feedback for this session has closed.',
    meta: { closedAt: closesAt.toISOString() },
  });

export const feedbackAlreadyGiven = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyGiven,
    message: 'You’ve already given feedback on this session.',
  });

export const feedbackEditClosed = (editableUntil: Date): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.editClosed,
    message: 'Feedback can only be changed for 24 hours.',
    meta: { editableUntil: editableUntil.toISOString() },
  });

export const feedbackAlreadyReported = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyReported,
    message: 'You’ve already reported a problem with this session.',
  });
