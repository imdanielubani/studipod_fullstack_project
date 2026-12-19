import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../common/swagger/api-docs';
import { MESSAGES_ERROR_CODES as CODES } from '../../modules/messaging/messaging.constants';
import { ONBOARDING_DOC_ERRORS } from '../onboarding/onboarding.docs';

// Errors of the webapp Messages endpoints, for the OpenAPI document.

export const MESSAGES_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: 'A field is missing or not allowed: empty or too long text (a caption may be empty), no file in a file message, a reply to a message that was removed or deleted, an emoji not offered, a reason not offered for this kind of report, details missing for "other", a message that isn’t the other person’s in this conversation, a study group report without messages or with messages from more than one member, or a story reply to a story that is no longer available (ran out, removed, not a partner’s, or blocked either way: `storyId` "unavailable") or to the candidate’s own story (`storyId` "own"). `details[]` names the field.',
  },
  unauthenticated: ONBOARDING_DOC_ERRORS.unauthenticated,
  rateLimited: ONBOARDING_DOC_ERRORS.rateLimited,
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'We couldn’t find this conversation.',
    when: 'No conversation (or message) with this id that the candidate is part of.',
  },
  notAllowed: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.notAllowed,
    message: 'You can’t message this person.',
    when: 'They aren’t partners (and no accepted message request), one of them blocked the other, the other account isn’t active, their "Who can message you" doesn’t allow a request, a message request waits for an answer (its sender can’t write again until it is accepted; its receiver accepts first), or the study group is suspended (read-only).',
  },
  requestLimited: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CODES.requestLimited,
    message: 'You’ve sent 10 message requests today. Try again later.',
    when: 'The candidate sent 10 message requests in the last 24 hours. `meta.retryAt` says when the next one is allowed.',
    meta: { retryAt: '2026-12-13T10:00:00.000Z', limit: 10 },
  },
  noRequest: {
    status: HttpStatus.CONFLICT,
    code: CODES.noRequest,
    message: 'There’s no message request to answer here.',
    when: 'Accept or delete when no message request waits for the candidate’s answer in this conversation (they sent it, it was answered, or they are partners).',
  },
  fileTooLarge: {
    status: HttpStatus.PAYLOAD_TOO_LARGE,
    code: CODES.fileTooLarge,
    message: 'That file is too large. Choose one of 50 MB or less.',
    when: 'Over 50 MB.',
    meta: { maxBytes: 52428800 },
  },
  fileUnsupported: {
    status: HttpStatus.UNSUPPORTED_MEDIA_TYPE,
    code: CODES.fileUnsupported,
    message: 'Send a JPG, PNG or WebP photo, or a PDF.',
    when: 'Not a JPG, PNG or WebP image or a PDF (checked from the contents, not the name), or a broken image.',
  },
  fileNotAllowed: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.fileNotAllowed,
    message: 'Files can be sent once they accept your message request.',
    when: 'The one message of a message request must be text.',
  },
  filesUnavailable: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: CODES.filesUnavailable,
    message: 'Sending files isn’t available right now.',
    when: 'Private file storage is not configured on this server.',
  },
  restricted: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.restricted,
    message: 'You can’t send messages for now.',
    when: 'Moderation paused messaging for this candidate. `meta.until` says when it ends.',
    meta: { until: '2026-12-19T10:00:00.000Z' },
  },
  notEditable: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.notEditable,
    message: 'Messages can be edited for 15 minutes after sending.',
    when: 'It isn’t the candidate’s own message (edit, delete for everyone), it was removed or deleted for everyone, it is a file sent without a caption (edit), or the time to change it has passed (15 minutes to edit, 24 hours to delete for everyone).',
  },
  sendRateLimited: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CODES.rateLimited,
    message: 'You’re sending messages too quickly. Wait a moment and try again.',
    when: 'The candidate sent 30 messages in the last minute. `meta.retryAt` says when the next one is allowed.',
    meta: { retryAt: '2026-12-12T10:01:00.000Z' },
  },
} as const satisfies Record<string, DocumentedError>;
