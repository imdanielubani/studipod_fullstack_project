import { isApiError } from '@/lib/api/api-error';

import { GROUPS_ERROR_CODES as CODES } from '../api/contract';

/** A Groups error the screens explain in their own words (`Groups.problems.*`). */
export type GroupProblem =
  | 'emailNotVerified'
  | 'planRequired'
  | 'limitReached'
  | 'notAllowed'
  | 'suspended'
  | 'full'
  | 'alreadyMember'
  | 'inviteOnly'
  | 'ownerMustTransfer'
  | 'invitationClosed'
  | 'removed'
  | 'membershipLimit'
  | 'alreadyReported'
  | 'ownerCannotReport'
  | 'notFound'
  | 'offline'
  | 'other';

const BY_CODE: Record<string, GroupProblem> = {
  [CODES.emailNotVerified]: 'emailNotVerified',
  [CODES.planRequired]: 'planRequired',
  [CODES.limitReached]: 'limitReached',
  [CODES.notAllowed]: 'notAllowed',
  [CODES.suspended]: 'suspended',
  [CODES.full]: 'full',
  [CODES.alreadyMember]: 'alreadyMember',
  [CODES.inviteOnly]: 'inviteOnly',
  [CODES.ownerMustTransfer]: 'ownerMustTransfer',
  [CODES.invitationClosed]: 'invitationClosed',
  [CODES.removed]: 'removed',
  [CODES.membershipLimit]: 'membershipLimit',
  [CODES.alreadyReported]: 'alreadyReported',
  [CODES.ownerCannotReport]: 'ownerCannotReport',
  [CODES.notFound]: 'notFound',
};

export function groupProblemOf(error: unknown): GroupProblem {
  if (!isApiError(error)) return 'other';
  if (error.isNetworkError) return 'offline';
  return BY_CODE[error.code] ?? 'other';
}

/** The values the problem's words need: spots left in a full group, the membership limit. */
export function problemValues(error: unknown): { count: number; limit: number } {
  const meta = isApiError(error) ? error.meta : {};
  return {
    count: typeof meta.spotsLeft === 'number' ? meta.spotsLeft : 0,
    limit: typeof meta.limit === 'number' ? meta.limit : 50,
  };
}

/** The `Groups.problems` key for an error (a full group with some room says how much). */
export function problemKey(error: unknown): string {
  const problem = groupProblemOf(error);
  if (problem === 'full' && problemValues(error).count > 0) return 'fullSpots';
  return problem;
}

/** The API's field errors on the group form: `name`, `description`, `examId`. */
export function fieldIssues(
  error: unknown,
): Partial<Record<'name' | 'description' | 'examId', string>> {
  if (!isApiError(error) || error.code !== CODES.validationFailed) return {};
  const issues: Partial<Record<'name' | 'description' | 'examId', string>> = {};
  for (const entry of error.fieldErrors) {
    if (entry.field === 'name' || entry.field === 'description' || entry.field === 'examId') {
      issues[entry.field] = entry.issue;
    }
  }
  return issues;
}
