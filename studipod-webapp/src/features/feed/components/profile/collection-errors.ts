import { COLLECTION_ERROR_CODES, COLLECTION_RULES } from '../../api/collections-contract';
import { isApiError } from '@/lib/api/api-error';

/** Where a problem with New or Edit collection shows: under the name, or above the buttons. */
export type CollectionProblem = {
  field: 'title' | 'form';
  key:
    | 'errors.nameEmpty'
    | 'errors.nameTooLong'
    | 'errors.nameTaken'
    | 'errors.limitReached'
    | 'errors.tooManyPosts'
    | 'errors.postsChanged'
    | 'errors.saveFailed';
  values?: Record<string, string | number>;
};

/** The name as it will be saved: trimmed, runs of spaces folded (as the API does). */
export const normaliseCollectionTitle = (title: string): string =>
  title.trim().replace(/\s+/g, ' ');

/** Checks the name before sending: empty or over 40 characters. */
export function titleProblem(title: string): CollectionProblem | null {
  const name = normaliseCollectionTitle(title);
  if (!name) return { field: 'title', key: 'errors.nameEmpty' };
  if (name.length > COLLECTION_RULES.titleMax) {
    return {
      field: 'title',
      key: 'errors.nameTooLong',
      values: { max: COLLECTION_RULES.titleMax },
    };
  }
  return null;
}

/** What the API's answer means for the person: by its stable code, never its message. */
export function collectionProblem(error: unknown, title: string): CollectionProblem {
  if (!isApiError(error)) return { field: 'form', key: 'errors.saveFailed' };
  if (error.code === COLLECTION_ERROR_CODES.nameTaken) {
    return {
      field: 'title',
      key: 'errors.nameTaken',
      values: { title: normaliseCollectionTitle(title) },
    };
  }
  if (error.code === COLLECTION_ERROR_CODES.limitReached) {
    const max =
      typeof error.meta.max === 'number' ? error.meta.max : COLLECTION_RULES.maxCollections;
    return { field: 'form', key: 'errors.limitReached', values: { max } };
  }
  const fields = error.fieldErrors;
  const titleIssue = fields.find((entry) => entry.field === 'title');
  if (titleIssue) {
    return titleIssue.issue === 'maxLength'
      ? { field: 'title', key: 'errors.nameTooLong', values: { max: COLLECTION_RULES.titleMax } }
      : { field: 'title', key: 'errors.nameEmpty' };
  }
  const postsIssue = fields.find((entry) => entry.field === 'postIds');
  if (postsIssue) {
    return postsIssue.issue === 'isOwnPost'
      ? { field: 'form', key: 'errors.postsChanged' }
      : { field: 'form', key: 'errors.tooManyPosts', values: { max: COLLECTION_RULES.maxPosts } };
  }
  return { field: 'form', key: 'errors.saveFailed' };
}
