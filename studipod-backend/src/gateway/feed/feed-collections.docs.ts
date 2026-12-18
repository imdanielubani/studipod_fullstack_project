import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../common/swagger/api-docs';
import { FEED_CANDIDATE_ERROR_CODES } from '../../modules/feed/feed.constants';
import {
  FEED_COLLECTION_ERROR_CODES as CODES,
  FEED_COLLECTION_RULES as RULES,
} from './feed-collections.rules';
import { FEED_DOC_ERRORS } from './feed.docs';

// Errors of the profile collection endpoints, for the OpenAPI document.

export const FEED_COLLECTION_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: `A title that is empty or over ${RULES.titleMax} characters, more than ${RULES.maxPosts} posts, a post that isn’t the candidate’s own (or was removed), or a cursor we didn’t give out. \`details[]\` names the field (\`title\`, \`postIds\` with issue \`isOwnPost\`, \`cursor\`).`,
  },
  unauthenticated: FEED_DOC_ERRORS.unauthenticated,
  rateLimited: FEED_DOC_ERRORS.rateLimited,
  personNotFound: {
    status: HttpStatus.NOT_FOUND,
    code: FEED_CANDIDATE_ERROR_CODES.notFound,
    message: 'We couldn’t find this person.',
    when: 'No such candidate, an account that isn’t active, or a block either way.',
  },
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: FEED_CANDIDATE_ERROR_CODES.notFound,
    message: 'This collection isn’t available.',
    when: 'No such collection; one an administrator removed (for everyone, its owner too); someone else’s with no posts the candidate may see, or its owner blocked either way; or, to change or delete, a collection that isn’t theirs.',
  },
  nameTaken: {
    status: HttpStatus.CONFLICT,
    code: CODES.nameTaken,
    message: 'You already have a collection with this name.',
    when: 'Another of the candidate’s collections has this title, whatever the case.',
  },
  limitReached: {
    status: HttpStatus.CONFLICT,
    code: CODES.limitReached,
    message: `You can have up to ${RULES.maxCollections} collections. Delete one to make another.`,
    when: `The candidate already has ${RULES.maxCollections} collections. \`meta.max\` is the limit.`,
    meta: { max: RULES.maxCollections },
  },
} as const satisfies Record<string, DocumentedError>;
