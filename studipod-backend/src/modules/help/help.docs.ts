import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../common/swagger/api-docs';
import { LEGAL_DOC_ERRORS } from '../legal/legal.docs';
import { HELP_ERROR_CODES as CODES, HELP_RULES as RULES } from './help.constants';

export const HELP_DOC_ERRORS = {
  validation: {
    ...LEGAL_DOC_ERRORS.validation,
    when: 'A field is missing, too long or not in the expected form (addresses use lowercase words and hyphens). `details` names the field.',
  },
  unauthenticated: LEGAL_DOC_ERRORS.unauthenticated,
  forbidden: {
    ...LEGAL_DOC_ERRORS.forbidden,
    when: 'Missing help.view (reading) or help.manage (any change). `meta.required` lists them.',
    meta: { required: ['help.manage'] },
  },
  rateLimited: LEGAL_DOC_ERRORS.rateLimited,
  articleNotFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'We couldn’t find this article.',
    when: 'No article with this id, or no such version.',
  },
  publicNotFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'We couldn’t find this article.',
    when: 'No published article with this address, or its topic is hidden.',
  },
  topicNotFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'We couldn’t find this topic.',
    when: 'No topic with this id.',
  },
  tooLarge: {
    status: HttpStatus.PAYLOAD_TOO_LARGE,
    code: CODES.tooLarge,
    message: 'This article is too long. Keep it under 100 KB.',
    when: `The body is over ${RULES.bodyMaxBytes} bytes (UTF-8).`,
    meta: { bytes: 120000, maxBytes: RULES.bodyMaxBytes },
  },
  draftChanged: {
    status: HttpStatus.CONFLICT,
    code: CODES.draftChanged,
    message: 'Someone else changed this draft. Reload it to see their changes.',
    when: 'The revision sent is not the current one. `meta.revision` is the current revision.',
    meta: { revision: 6 },
  },
  nothingToPublish: {
    status: HttpStatus.CONFLICT,
    code: CODES.nothingToPublish,
    message: 'Candidates already read this text.',
    when: 'The draft is the same as the published text.',
  },
  incomplete: {
    status: HttpStatus.CONFLICT,
    code: CODES.incomplete,
    message: 'Add a title, a summary and the text before publishing.',
    when: 'The draft’s summary or text is empty.',
  },
  notPublished: {
    status: HttpStatus.CONFLICT,
    code: CODES.notPublished,
    message: 'This article isn’t published.',
    when: 'Unpublishing an article candidates can’t read.',
  },
  slugTaken: {
    status: HttpStatus.CONFLICT,
    code: CODES.slugTaken,
    message: 'Another article already uses this address.',
    when: 'The slug belongs to another article.',
    meta: { slug: 'cancel-reschedule' },
  },
  keyTaken: {
    status: HttpStatus.CONFLICT,
    code: CODES.keyTaken,
    message: 'Another topic already uses this address.',
    when: 'The key belongs to another topic.',
    meta: { key: 'sessions' },
  },
  topicNotEmpty: {
    status: HttpStatus.CONFLICT,
    code: CODES.topicNotEmpty,
    message: 'Move or delete this topic’s articles first.',
    when: 'Deleting a topic that still has articles.',
    meta: { articles: 3 },
  },
  orderMismatch: {
    status: HttpStatus.CONFLICT,
    code: CODES.orderMismatch,
    message: 'The list changed while you were reordering it. Reload it and try again.',
    when: 'The ids sent are not exactly the ids of the list.',
  },
  unknownRelated: {
    status: HttpStatus.BAD_REQUEST,
    code: CODES.unknownRelated,
    message: 'Some related articles don’t exist.',
    when: 'A related slug names no article, or the article itself.',
    meta: { slugs: ['no-such-article'] },
  },
  tooMany: {
    status: HttpStatus.CONFLICT,
    code: CODES.tooMany,
    message: 'There can be at most 50 here.',
    when: `More than ${RULES.maxTopics} topics or ${RULES.maxArticlesPerTopic} articles in a topic.`,
    meta: { max: RULES.maxTopics },
  },
} satisfies Record<string, DocumentedError>;
