import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../common/exceptions/api.exception';
import {
  FEED_CANDIDATE_ERROR_CODES as CODES,
  FEED_CANDIDATE_RULES as RULES,
} from '../../modules/feed/feed.constants';

const MB = 1024 * 1024;

export const feedNotFound = (message = 'This post isn’t available.'): ApiException =>
  new ApiException({ status: HttpStatus.NOT_FOUND, code: CODES.notFound, message });

export const commentNotFound = (): ApiException =>
  feedNotFound('This comment isn’t available any more.');

export const personNotFound = (): ApiException => feedNotFound('We couldn’t find this person.');

export const emailNotVerified = (): ApiException =>
  new ApiException({
    status: HttpStatus.FORBIDDEN,
    code: CODES.emailNotVerified,
    message: 'Confirm your email address to post.',
  });

export const postingPaused = (until: Date): ApiException =>
  new ApiException({
    status: HttpStatus.FORBIDDEN,
    code: CODES.postingPaused,
    message: 'Posting is paused on your account for now. You can still read, like and comment.',
    meta: { until: until.toISOString() },
  });

export const commentsOff = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.commentsOff,
    message: 'Comments are turned off on this post.',
  });

export const feedNotAllowed = (message: string): ApiException =>
  new ApiException({ status: HttpStatus.FORBIDDEN, code: CODES.notAllowed, message });

export const filesUnavailable = (): ApiException =>
  new ApiException({
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: CODES.filesUnavailable,
    message: 'Photos and videos can’t be shared right now. Try again later.',
  });

export const fileMissing = (): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.fileMissing,
    message: 'Choose a photo or video to share.',
  });

export const fileTooLarge = (maxBytes: number): ApiException =>
  new ApiException({
    status: HttpStatus.PAYLOAD_TOO_LARGE,
    code: CODES.fileTooLarge,
    message:
      maxBytes >= RULES.videoMaxBytes
        ? `That video is too large. Choose one of ${RULES.videoMaxBytes / MB} MB or less.`
        : `That photo is too large. Choose one of ${RULES.photoMaxBytes / MB} MB or less.`,
    meta: { maxBytes },
  });

export const fileUnsupported = (): ApiException =>
  new ApiException({
    status: HttpStatus.UNSUPPORTED_MEDIA_TYPE,
    code: CODES.fileUnsupported,
    message: 'Share a JPG, PNG or WebP photo, or an MP4 or MOV video.',
  });

export const videoTooLong = (maxSeconds: number): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.videoTooLong,
    message: `Reels can be up to ${maxSeconds} seconds long. Trim it and try again.`,
    meta: { maxSeconds },
  });

export const uploadNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.uploadNotFound,
    message: 'One of your photos or videos didn’t finish uploading. Add it again.',
  });

export const tooManyUploads = (): ApiException =>
  new ApiException({
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CODES.tooManyUploads,
    message: 'You have too many videos uploading. Finish or remove some, then try again.',
    meta: { maxOpen: RULES.directUploadMaxOpen },
  });

export const invalidField = (field: string, issue: string, message: string): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: COMMON_ERROR_CODES.validationFailed,
    message,
    details: [{ field, issue }],
  });

export const storyNotFound = (): ApiException => feedNotFound('This story isn’t available.');

export const storyVideoTooLong = (maxSeconds: number): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.videoTooLong,
    message: `Videos in a story can be up to ${maxSeconds} seconds long. Choose a shorter one.`,
    meta: { maxSeconds },
  });

export const tooManyStories = (max: number): ApiException =>
  new ApiException({
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CODES.tooManyStories,
    message: `You can share up to ${max} stories a day. Try again later.`,
    meta: { max },
  });
