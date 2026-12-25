import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../common/exceptions/api.exception';
import { HELP_ERROR_CODES as CODES, HELP_RULES as RULES } from './help.constants';

const notFound = (message: string) => (): ApiException =>
  new ApiException({ status: HttpStatus.NOT_FOUND, code: COMMON_ERROR_CODES.notFound, message });

export const articleNotFound = notFound('We couldn’t find this article.');
export const topicNotFound = notFound('We couldn’t find this topic.');
export const versionNotFound = notFound('We couldn’t find this version.');

export const bodyTooLarge = (bytes: number): ApiException =>
  new ApiException({
    status: HttpStatus.PAYLOAD_TOO_LARGE,
    code: CODES.tooLarge,
    message: 'This article is too long. Keep it under 100 KB.',
    meta: { bytes, maxBytes: RULES.bodyMaxBytes },
  });

export const draftChanged = (revision: number): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.draftChanged,
    message: 'Someone else changed this draft. Reload it to see their changes.',
    meta: { revision },
  });

export const nothingToPublish = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.nothingToPublish,
    message: 'Candidates already read this text.',
  });

export const notPublished = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.notPublished,
    message: 'This article isn’t published.',
  });

export const slugTaken = (slug: string): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.slugTaken,
    message: 'Another article already uses this address.',
    meta: { slug },
  });

export const keyTaken = (key: string): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.keyTaken,
    message: 'Another topic already uses this address.',
    meta: { key },
  });

export const topicNotEmpty = (articles: number): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.topicNotEmpty,
    message: 'Move or delete this topic’s articles first.',
    meta: { articles },
  });

export const orderMismatch = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.orderMismatch,
    message: 'The list changed while you were reordering it. Reload it and try again.',
  });

export const unknownRelated = (slugs: readonly string[]): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.unknownRelated,
    message: 'Some related articles don’t exist.',
    meta: { slugs: [...slugs] },
  });

export const tooMany = (max: number): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.tooMany,
    message: `There can be at most ${max} here.`,
    meta: { max },
  });

export const incomplete = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.incomplete,
    message: 'Add a title, a summary and the text before publishing.',
  });
