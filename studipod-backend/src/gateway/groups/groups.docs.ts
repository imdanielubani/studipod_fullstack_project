import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../common/swagger/api-docs';
import { GROUP_RULES, GROUPS_ERROR_CODES as CODES } from '../../modules/groups/groups.constants';
import { ONBOARDING_DOC_ERRORS } from '../onboarding/onboarding.docs';

// Errors of the webapp Groups endpoints, for the OpenAPI document.

export const GROUPS_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: 'A field is missing or not allowed: a name under 3 or over 60 characters, an about over 500, an exam not in the directory, an open group without an exam, a role that isn’t `moderator` or `member`, or a report reason that isn’t spam, harassment, offensive or other (other needs `details`, at most 500 characters). `details[]` names the field.',
  },
  unauthenticated: ONBOARDING_DOC_ERRORS.unauthenticated,
  rateLimited: ONBOARDING_DOC_ERRORS.rateLimited,
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'We couldn’t find this group.',
    when: 'No such group (or it was deleted), or the candidate can’t see it: not a member, not open and no invitation, or a block either way with the admin. Also an unknown invitation or member.',
  },
  emailNotVerified: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.emailNotVerified,
    message: 'Confirm your email address first.',
    when: 'Creating, joining or accepting needs a confirmed email address.',
  },
  planRequired: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.planRequired,
    message: 'Creating a study group is part of StudiPod Plus.',
    when: 'Creating a group needs the Plus plan (members don’t need it).',
  },
  limitReached: {
    status: HttpStatus.CONFLICT,
    code: CODES.limitReached,
    message: `You can be the admin of up to ${GROUP_RULES.maxOwnedGroups} study groups. Delete one or hand it to someone else first.`,
    when: `The candidate is already the admin of ${GROUP_RULES.maxOwnedGroups} groups.`,
    meta: { limit: GROUP_RULES.maxOwnedGroups },
  },
  notAllowed: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.notAllowed,
    message: 'Your role in this group doesn’t allow this.',
    when: 'Editing and inviting need the admin or a moderator; deleting, roles and handing on need the admin; moderators remove plain members only. Also an account that isn’t active.',
  },
  suspended: {
    status: HttpStatus.CONFLICT,
    code: CODES.suspended,
    message: 'This group is suspended, so it can’t be changed for now.',
    when: 'StudiPod suspended the group: members can only leave, and the admin can delete it.',
  },
  full: {
    status: HttpStatus.CONFLICT,
    code: CODES.full,
    message: 'This group is full.',
    when: 'Members plus pending invitations would pass the member limit. `meta.spotsLeft` says how many more fit.',
    meta: { memberLimit: GROUP_RULES.memberLimit, spotsLeft: 0 },
  },
  alreadyMember: {
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyMember,
    message: 'You’re already in this group.',
    when: 'Joining a group the candidate is already in.',
  },
  inviteOnly: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.inviteOnly,
    message: 'This group is invite only. Ask a member to invite you.',
    when: 'Joining an invite-only group without an invitation.',
  },
  ownerMustTransfer: {
    status: HttpStatus.CONFLICT,
    code: CODES.ownerMustTransfer,
    message: 'Hand the group to another member before you leave, or delete it.',
    when: 'The admin leaves while others are still in the group.',
  },
  invitationClosed: {
    status: HttpStatus.CONFLICT,
    code: CODES.invitationClosed,
    message: 'This invitation was already answered or withdrawn.',
    when: 'Answering or withdrawing an invitation that isn’t pending any more.',
  },
  removed: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.removed,
    message: 'You were removed from this group. You can join again if a member invites you.',
    when: 'An admin, moderator or StudiPod removed the candidate from this group. A new invitation from a current admin or moderator lets them back.',
  },
  membershipLimit: {
    status: HttpStatus.CONFLICT,
    code: CODES.membershipLimit,
    message: `You can be in up to ${GROUP_RULES.maxMemberships} study groups. Leave one first.`,
    when: `The candidate is already in ${GROUP_RULES.maxMemberships} groups (including ones they’re the admin of). Also applies to creating a group.`,
    meta: { limit: GROUP_RULES.maxMemberships },
  },
  ownerCannotReport: {
    status: HttpStatus.CONFLICT,
    code: CODES.ownerCannotReport,
    message:
      'You’re this group’s admin, so you can’t report it. You can edit or delete it instead.',
    when: 'The admin reports their own group.',
  },
  alreadyReported: {
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyReported,
    message: 'You already reported this group. We’re looking into it.',
    when: 'The candidate’s earlier report about this group is still open (StudiPod hasn’t resolved it yet).',
  },
} as const satisfies Record<string, DocumentedError>;
