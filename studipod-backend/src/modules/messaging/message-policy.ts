import { MessagePolicy } from '../../database/prisma/generated/client';
import { policyAllowsRequest } from './message-rules';
import type { MessagePolicyValue } from './messaging.constants';

// "Who can message you": the stored value and the one the API speaks.

export const POLICY_TO_API: Record<MessagePolicy, MessagePolicyValue> = {
  [MessagePolicy.EVERYONE]: 'everyone',
  [MessagePolicy.PARTNERS_GROUPS]: 'partnersGroups',
  [MessagePolicy.PARTNERS]: 'partners',
};

export const POLICY_FROM_API: Record<MessagePolicyValue, MessagePolicy> = {
  everyone: MessagePolicy.EVERYONE,
  partnersGroups: MessagePolicy.PARTNERS_GROUPS,
  partners: MessagePolicy.PARTNERS,
};

/**
 * Whether someone's setting lets a non-partner send them a request. `sharesGroup`: the two
 * are both members of an active study group (only `partnersGroups` looks at it).
 */
export function acceptsRequests(policy: MessagePolicy, sharesGroup = false): boolean {
  return policyAllowsRequest(POLICY_TO_API[policy], { studyGroup: sharesGroup });
}
