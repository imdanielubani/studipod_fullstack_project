import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../common/exceptions/api.exception';
import { RESOURCE_ERROR_CODES as CODES, RESOURCE_RULES as RULES } from './resources.constants';

const MB = 1024 * 1024;

export const FILE_TYPES_SENTENCE = 'a PDF, Word (.doc, .docx) or PowerPoint (.ppt, .pptx) file';

export const resourceNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'This resource isn’t available.',
  });

export const emailNotVerified = (): ApiException =>
  new ApiException({
    status: HttpStatus.FORBIDDEN,
    code: CODES.emailNotVerified,
    message: 'Confirm your email address to add resources.',
  });

export const filesUnavailable = (): ApiException =>
  new ApiException({
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: CODES.filesUnavailable,
    message: 'Resources can’t be uploaded or downloaded right now. Try again later.',
  });

export const fileTooLarge = (): ApiException =>
  new ApiException({
    status: HttpStatus.PAYLOAD_TOO_LARGE,
    code: CODES.fileTooLarge,
    message: `That file is too large. Choose one of ${RULES.maxBytes / MB} MB or less.`,
    meta: { maxBytes: RULES.maxBytes },
  });

export const fileUnsupported = (): ApiException =>
  new ApiException({
    status: HttpStatus.UNSUPPORTED_MEDIA_TYPE,
    code: CODES.fileUnsupported,
    message: `Choose ${FILE_TYPES_SENTENCE}.`,
  });

export const uploadNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: CODES.uploadNotFound,
    message: 'We couldn’t find that upload. Choose the file again.',
  });

export const tooManyUploads = (): ApiException =>
  new ApiException({
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CODES.tooManyUploads,
    message: 'Finish the files you are uploading before you start another.',
    meta: { maxOpen: RULES.maxOpenUploads },
  });

export const notOwner = (): ApiException =>
  new ApiException({
    status: HttpStatus.FORBIDDEN,
    code: CODES.notOwner,
    message: 'Only the person who added this resource can change it.',
  });

export const alreadyReported = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyReported,
    message: 'You already reported this resource. We’ll look into it.',
  });

export const ownResource = (): ApiException =>
  new ApiException({
    status: HttpStatus.FORBIDDEN,
    code: CODES.ownResource,
    message: 'You can’t report a resource you added.',
  });

export const invalidState = (message: string): ApiException =>
  new ApiException({ status: HttpStatus.CONFLICT, code: CODES.invalidState, message });

export const alreadyResolved = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyResolved,
    message: 'This report was already resolved.',
  });

export const invalidField = (field: string, issue: string, message: string): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: COMMON_ERROR_CODES.validationFailed,
    message,
    details: [{ field, issue }],
  });
