import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../../common/exceptions/api.exception';
import { ADMIN_GROUPS_ERROR_CODES as CODES } from './admin-groups.constants';

export const groupNotFound = (message = 'We couldn’t find this group.'): ApiException =>
  new ApiException({ status: HttpStatus.NOT_FOUND, code: COMMON_ERROR_CODES.notFound, message });

export const memberNotFound = (): ApiException => groupNotFound('This person isn’t in the group.');

export const invalidState = (message: string): ApiException =>
  new ApiException({ status: HttpStatus.CONFLICT, code: CODES.invalidState, message });

export const reportNotFound = (): ApiException =>
  groupNotFound('We couldn’t find this report about the group.');

export const alreadyResolved = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyResolved,
    message: 'This report was already resolved.',
  });
