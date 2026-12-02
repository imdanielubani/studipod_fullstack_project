import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../common/exceptions/api.exception';

/** No valid candidate session: the webapp shows Log in. */
export const candidateUnauthenticated = (): ApiException =>
  new ApiException({
    status: HttpStatus.UNAUTHORIZED,
    code: COMMON_ERROR_CODES.unauthenticated,
    message: 'Your session has ended. Log in again.',
  });
