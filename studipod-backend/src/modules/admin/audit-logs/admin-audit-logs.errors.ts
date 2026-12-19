import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../../common/exceptions/api.exception';

export const auditEntryNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: COMMON_ERROR_CODES.notFound,
    message: 'We couldn’t find this audit log entry.',
  });
