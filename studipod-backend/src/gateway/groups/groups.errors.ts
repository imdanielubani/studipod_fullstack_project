import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../common/exceptions/api.exception';
import { GROUP_RULES, GROUPS_ERROR_CODES as CODES } from '../../modules/groups/groups.constants';

export const groupNotFound = (message = 'We couldn’t find this group.'): ApiException =>
  new ApiException({ status: HttpStatus.NOT_FOUND, code: CODES.notFound, message });

export const invitationNotFound = (): ApiException =>
  groupNotFound('We couldn’t find this invitation.');

export const memberNotFound = (): ApiException => groupNotFound('This person isn’t in the group.');

export const emailNotVerified = (): ApiException =>
  new ApiException({
    status: HttpStatus.FORBIDDEN,
    code: CODES.emailNotVerified,
    message: 'Confirm your email address first.',
  });

export const planRequired = (): ApiException =>
  new ApiException({
    status: HttpStatus.FORBIDDEN,
    code: CODES.planRequired,
    message: 'Creating a study group is part of StudiPod Plus.',
  });

export const limitReached = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.limitReached,
    message: `You can be the admin of up to ${GROUP_RULES.maxOwnedGroups} study groups. Delete one or hand it to someone else first.`,
    meta: { limit: GROUP_RULES.maxOwnedGroups },
  });

export const notAllowed = (message = 'Your role in this group doesn’t allow this.'): ApiException =>
  new ApiException({ status: HttpStatus.FORBIDDEN, code: CODES.notAllowed, message });

export const groupSuspended = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.suspended,
    message: 'This group is suspended, so it can’t be changed for now.',
  });

export const groupFull = (memberLimit: number, spotsLeft: number): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.full,
    message:
      spotsLeft === 0
        ? 'This group is full.'
        : `This group has room for ${spotsLeft} more ${spotsLeft === 1 ? 'person' : 'people'}.`,
    meta: { memberLimit, spotsLeft },
  });

export const alreadyMember = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyMember,
    message: 'You’re already in this group.',
  });

export const inviteOnly = (): ApiException =>
  new ApiException({
    status: HttpStatus.FORBIDDEN,
    code: CODES.inviteOnly,
    message: 'This group is invite only. Ask a member to invite you.',
  });

export const ownerMustTransfer = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.ownerMustTransfer,
    message: 'Hand the group to another member before you leave, or delete it.',
  });

export const invitationClosed = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.invitationClosed,
    message: 'This invitation was already answered or withdrawn.',
  });

export const invalidField = (field: string, issue: string, message: string): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: COMMON_ERROR_CODES.validationFailed,
    message,
    details: [{ field, issue }],
  });

export const removedFromGroup = (): ApiException =>
  new ApiException({
    status: HttpStatus.FORBIDDEN,
    code: CODES.removed,
    message: 'You were removed from this group. You can join again if a member invites you.',
  });

export const membershipLimit = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.membershipLimit,
    message: `You can be in up to ${GROUP_RULES.maxMemberships} study groups. Leave one first.`,
    meta: { limit: GROUP_RULES.maxMemberships },
  });

export const ownerCannotReport = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.ownerCannotReport,
    message:
      'You’re this group’s admin, so you can’t report it. You can edit or delete it instead.',
  });

export const alreadyReported = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyReported,
    message: 'You already reported this group. We’re looking into it.',
  });
