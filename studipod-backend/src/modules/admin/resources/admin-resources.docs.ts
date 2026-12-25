import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../../common/swagger/api-docs';
import { RESOURCE_DOC_ERRORS } from '../../../gateway/resources/resources.docs';
import { RESOURCE_ERROR_CODES as CODES } from '../../resources/resources.constants';
import { ADMIN_EMAILS_DOC_ERRORS } from '../emails/admin-emails.docs';

export const ADMIN_RESOURCES_DOC_ERRORS = {
  validation: RESOURCE_DOC_ERRORS.validation,
  unauthenticated: ADMIN_EMAILS_DOC_ERRORS.unauthenticated,
  rateLimited: ADMIN_EMAILS_DOC_ERRORS.rateLimited,
  forbidden: {
    status: HttpStatus.FORBIDDEN,
    code: 'FORBIDDEN',
    message: 'You do not have permission to do this.',
    when: 'Missing resources.view (reading) or resources.manage (changes). `meta.required` lists them.',
    meta: { required: ['resources.manage'] },
  },
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'This resource isn’t available.',
    when: 'Unknown resource, or the report isn’t about this resource.',
  },
  invalidState: {
    status: HttpStatus.CONFLICT,
    code: CODES.invalidState,
    message: 'This resource is already removed.',
    when: 'Removing a removed resource or restoring a live one.',
  },
  alreadyResolved: {
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyResolved,
    message: 'This report was already resolved.',
    when: 'Resolving a report that is already resolved.',
  },
  uploadNotFound: RESOURCE_DOC_ERRORS.uploadNotFound,
  fileTooLarge: RESOURCE_DOC_ERRORS.fileTooLarge,
  fileUnsupported: RESOURCE_DOC_ERRORS.fileUnsupported,
  tooManyUploads: RESOURCE_DOC_ERRORS.tooManyUploads,
  filesUnavailable: RESOURCE_DOC_ERRORS.filesUnavailable,
} as const satisfies Record<string, DocumentedError>;
