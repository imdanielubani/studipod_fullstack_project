import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../../common/exceptions/api.exception';
import { MODERATION_ERROR_CODES as CODES } from '../../moderation/moderation.constants';

export const caseNotFound = (message = 'We couldn’t find this report.'): ApiException =>
  new ApiException({ status: HttpStatus.NOT_FOUND, code: CODES.notFound, message });

export const invalidState = (
  message = 'This report can’t be changed that way now.',
): ApiException =>
  new ApiException({ status: HttpStatus.CONFLICT, code: CODES.invalidState, message });

export const notAllowed = (message: string): ApiException =>
  new ApiException({ status: HttpStatus.FORBIDDEN, code: CODES.notAllowed, message });

export const alreadyDecided = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyDecided,
    message: 'A decision was already saved on this report.',
  });

export const accessRequired = (): ApiException =>
  new ApiException({
    status: HttpStatus.FORBIDDEN,
    code: CODES.accessRequired,
    message: 'Open the private messages first. Access lasts 30 minutes.',
  });

export const invalidField = (field: string, issue: string, message: string): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: COMMON_ERROR_CODES.validationFailed,
    message,
    details: [{ field, issue }],
  });
