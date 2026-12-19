import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../common/swagger/api-docs';
import {
  FEED_CANDIDATE_ERROR_CODES as CODES,
  FEED_CANDIDATE_RULES as RULES,
} from '../../modules/feed/feed.constants';
import { ONBOARDING_DOC_ERRORS } from '../onboarding/onboarding.docs';

// Errors of the webapp Feed endpoints, for the OpenAPI document.

const MB = 1024 * 1024;

export const FEED_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: `A field is missing or not allowed: a caption or comment over ${RULES.captionMax} characters, alt text over ${RULES.altMax}, more than ${RULES.maxMedia} photos or videos, audience \`exam\` without exams or with an exam that isn’t in My exams, a reel shorter than ${RULES.reelMinSeconds} second, \`media\` on a reel or with a photo or video that isn’t in the post, a post left with no caption and no photos or videos, a cursor we didn’t give out, or a report reason that doesn’t fit what is reported. \`details[]\` names the field.`,
  },
  unauthenticated: ONBOARDING_DOC_ERRORS.unauthenticated,
  rateLimited: ONBOARDING_DOC_ERRORS.rateLimited,
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'This post isn’t available.',
    when: 'No such post, reel, comment, collection, story or person, or the candidate can’t see it: deleted, removed, hidden, shared with an audience they aren’t in, a block either way, or a story of someone who isn’t their study partner or that ran out.',
  },
  emailNotVerified: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.emailNotVerified,
    message: 'Confirm your email address to post.',
    when: 'Uploading and sharing need a confirmed email address.',
  },
  postingPaused: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.postingPaused,
    message: 'Posting is paused on your account for now. You can still read, like and comment.',
    when: 'An administrator paused the candidate’s posting. `meta.until` says when it ends.',
    meta: { until: '2026-12-25T09:00:00.000Z' },
  },
  commentsOff: {
    status: HttpStatus.CONFLICT,
    code: CODES.commentsOff,
    message: 'Comments are turned off on this post.',
    when: 'The author (or an administrator) turned comments off.',
  },
  notAllowed: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.notAllowed,
    message: 'You can only unfollow your study partners.',
    when: 'Hiding or reporting your own post or comment, reporting your own collection or story, muting yourself, or unfollowing someone who isn’t a study partner.',
  },
  filesUnavailable: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: CODES.filesUnavailable,
    message: 'Photos and videos can’t be shared right now. Try again later.',
    when: 'File storage isn’t set up.',
  },
  fileMissing: {
    status: HttpStatus.BAD_REQUEST,
    code: CODES.fileMissing,
    message: 'Choose a photo or video to share.',
    when: 'No `file` part, an empty file, a third part, or a broken multipart body.',
  },
  fileTooLarge: {
    status: HttpStatus.PAYLOAD_TOO_LARGE,
    code: CODES.fileTooLarge,
    message: `That video is too large. Choose one of ${RULES.videoMaxBytes / MB} MB or less.`,
    when: `Photos over ${RULES.photoMaxBytes / MB} MB, videos over ${RULES.videoMaxBytes / MB} MB.`,
    meta: { maxBytes: RULES.videoMaxBytes },
  },
  fileUnsupported: {
    status: HttpStatus.UNSUPPORTED_MEDIA_TYPE,
    code: CODES.fileUnsupported,
    message: 'Share a JPG, PNG or WebP photo, or an MP4 or MOV video.',
    when: 'The contents aren’t one of those (the name and stated type are ignored), or the cover still isn’t a photo.',
  },
  videoTooLong: {
    status: HttpStatus.BAD_REQUEST,
    code: CODES.videoTooLong,
    message: `Reels can be up to ${RULES.reelMaxSeconds} seconds long. Trim it and try again.`,
    when: `A reel longer than ${RULES.reelMaxSeconds} seconds between start and end, or a video in a post longer than ${RULES.postVideoMaxSeconds / 60} minutes.`,
    meta: { maxSeconds: RULES.reelMaxSeconds },
  },
  uploadNotFound: {
    status: HttpStatus.BAD_REQUEST,
    code: CODES.uploadNotFound,
    message: 'One of your photos or videos didn’t finish uploading. Add it again.',
    when: 'An upload id that isn’t the candidate’s, was already shared, or is over a day old.',
  },
  directUploadNotFound: {
    status: HttpStatus.BAD_REQUEST,
    code: CODES.uploadNotFound,
    message: 'One of your photos or videos didn’t finish uploading. Add it again.',
    when: `A direct upload id that isn’t the candidate’s, was already finished, is over ${RULES.directUploadLifetimeMs / 3_600_000} hours old, or whose file never arrived in storage (the PUT failed or hasn’t finished).`,
  },
  tooManyUploads: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CODES.tooManyUploads,
    message: 'You have too many videos uploading. Finish or remove some, then try again.',
    when: `The candidate already has ${RULES.directUploadMaxOpen} direct uploads started and not finished in the last ${RULES.directUploadLifetimeMs / 3_600_000} hours.`,
    meta: { maxOpen: RULES.directUploadMaxOpen },
  },
} as const satisfies Record<string, DocumentedError>;
