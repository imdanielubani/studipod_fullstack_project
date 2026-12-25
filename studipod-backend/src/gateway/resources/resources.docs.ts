import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../common/swagger/api-docs';
import {
  RESOURCE_ERROR_CODES as CODES,
  RESOURCE_RULES as RULES,
} from '../../modules/resources/resources.constants';
import { FILE_TYPES_SENTENCE } from '../../modules/resources/resources.errors';
import { ONBOARDING_DOC_ERRORS } from '../onboarding/onboarding.docs';

const MB = 1024 * 1024;

/** Errors of the Resource library, for the OpenAPI document (candidate and admin routes). */
export const RESOURCE_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: `A field is missing or not allowed: a title of fewer than ${RULES.titleMin} or more than ${RULES.titleMax} characters, a description over ${RULES.descriptionMax}, both or neither of \`examId\` and \`categoryId\`, an exam or category not in the catalogue, a subject that isn’t in the exam’s syllabus, a filter that isn’t offered, or a report of "other" without details. \`details[]\` names the field.`,
  },
  unauthenticated: ONBOARDING_DOC_ERRORS.unauthenticated,
  rateLimited: ONBOARDING_DOC_ERRORS.rateLimited,
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'This resource isn’t available.',
    when: 'No such resource, or the candidate can’t see it: removed by StudiPod (unless it is theirs), or added by an account that isn’t active.',
  },
  emailNotVerified: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.emailNotVerified,
    message: 'Confirm your email address to add resources.',
    when: 'Adding a resource needs a confirmed email address.',
  },
  notOwner: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.notOwner,
    message: 'Only the person who added this resource can change it.',
    when: 'Editing or deleting someone else’s resource (or a StudiPod team one).',
  },
  ownResource: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.ownResource,
    message: 'You can’t report a resource you added.',
    when: 'Reporting your own resource.',
  },
  alreadyReported: {
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyReported,
    message: 'You already reported this resource. We’ll look into it.',
    when: 'The candidate has an open report about it already.',
  },
  removed: {
    status: HttpStatus.CONFLICT,
    code: CODES.invalidState,
    message: 'This resource was removed by StudiPod, so it can’t be downloaded.',
    when: 'Downloading your own resource after an administrator removed it.',
  },
  filesUnavailable: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: CODES.filesUnavailable,
    message: 'Resources can’t be uploaded or downloaded right now. Try again later.',
    when: 'File storage (the private bucket) isn’t set up.',
  },
  fileTooLarge: {
    status: HttpStatus.PAYLOAD_TOO_LARGE,
    code: CODES.fileTooLarge,
    message: `That file is too large. Choose one of ${RULES.maxBytes / MB} MB or less.`,
    when: `The declared or stored size is over ${RULES.maxBytes / MB} MB.`,
    meta: { maxBytes: RULES.maxBytes },
  },
  fileUnsupported: {
    status: HttpStatus.UNSUPPORTED_MEDIA_TYPE,
    code: CODES.fileUnsupported,
    message: `Choose ${FILE_TYPES_SENTENCE}.`,
    when: 'The name’s extension or the browser’s stated type isn’t one of those, or (on finishing) the stored file’s size differs from the one declared or its contents aren’t the type its name says (a renamed file). A file that fails is deleted.',
  },
  uploadNotFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.uploadNotFound,
    message: 'We couldn’t find that upload. Choose the file again.',
    when: `No such upload of yours, it was used already, it is older than ${RULES.uploadLifetimeMs / 3_600_000} hours, or the PUT hasn’t reached storage yet (try again when it has).`,
  },
  tooManyUploads: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CODES.tooManyUploads,
    message: 'Finish the files you are uploading before you start another.',
    when: `${RULES.maxOpenUploads} uploads started and not finished.`,
    meta: { maxOpen: RULES.maxOpenUploads },
  },
} as const satisfies Record<string, DocumentedError>;
