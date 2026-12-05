import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../common/exceptions/api.exception';
import { EXAMS_ERROR_CODES as CODES, MAX_MY_EXAMS } from './exams.constants';

/** An exam that isn't listed (or doesn't exist), or one that isn't in the candidate's exams. */
export const examNotFound = (message = 'This exam isn’t listed.'): ApiException =>
  new ApiException({ status: HttpStatus.NOT_FOUND, code: COMMON_ERROR_CODES.notFound, message });

export const myExamsLimit = (): ApiException =>
  new ApiException({
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: CODES.limit,
    message: `You can prepare for up to ${MAX_MY_EXAMS} exams. Remove one to add another.`,
    meta: { limit: MAX_MY_EXAMS },
  });

export const lastExam = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.lastExam,
    message: 'You need at least one exam. Add another before removing this one.',
  });
