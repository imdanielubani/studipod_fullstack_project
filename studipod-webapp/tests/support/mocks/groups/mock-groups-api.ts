import { ApiError } from '@/lib/api/api-error';
import { useSessionStore } from '@/stores/session-store';

import {
  GROUP_REPORT_REASONS,
  GROUP_RULES,
  GROUPS_ERROR_CODES as CODES,
  type CantCreateReason,
  type GroupAbilities,
  type GroupDetail,
  type GroupReport,
  type GroupRole,
  type GroupsApi,
  type GroupSummary,
  type InviteResult,
  type InviteSkipReason,
} from '@/features/groups/api/contract';
import {
  MOCK_EXAM_NAMES,
  MOCK_ME_ID,
  MOCK_MY_EXAM_IDS,
  MOCK_PARTNER_IDS,
  mockGroupsState,
  mockPerson,
  newMockId,
  type StoredGroup,
  groupInitials,
} from './mock-groups-state';

/**
 * In-memory Groups API for development (tests only) and the built-in sample,
 * answering the way studipod-backend does: creating needs a confirmed email and Plus (the
 * signed-in session's `plan`), at most 10 owned groups, 50 members (pending invitations
 * count), roles decide who may edit, invite, remove and hand the group on.
 */

/** Groups one candidate may be in. */
const MEMBERSHIP_LIMIT = 50;

type Options = { latencyMs?: number; now?: () => number };

function fail(status: number, code: string, message: string, meta: Record<string, unknown> = {}) {
  return new ApiError({ status, code, message, meta });
}

const notFound = () => fail(404, CODES.notFound, 'We couldn’t find this group.');
const notAllowed = () => fail(403, CODES.notAllowed, 'Your role in this group doesn’t allow this.');
const suspended = () =>
  fail(409, CODES.suspended, 'This group is suspended, so it can’t be changed for now.');
const invalid = (field: string, issue: string, message: string) =>
  new ApiError({
    status: 400,
    code: CODES.validationFailed,
    message,
    fieldErrors: [{ field, issue }],
  });

/** Who the mock thinks is signed in: the session's email check and plan. */
function standing() {
  const candidate = useSessionStore.getState().session?.candidate;
  return {
    emailVerified: candidate?.emailVerified ?? true,
    isPlus: (candidate?.plan ?? 'plus') === 'plus',
  };
}

const roleOf = (group: StoredGroup, userId = MOCK_ME_ID): GroupRole | null =>
  group.members.find((member) => member.userId === userId)?.role ?? null;

const pendingOf = (group: StoredGroup) =>
  group.invitations.filter((invitation) => invitation.status === 'pending');

const myInvitation = (group: StoredGroup) =>
  pendingOf(group).find((invitation) => invitation.userId === MOCK_ME_ID) ?? null;

const isFull = (group: StoredGroup) =>
  group.members.length + pendingOf(group).length >= group.memberLimit;

function summaryOf(group: StoredGroup): GroupSummary {
  const role = roleOf(group);
  return {
    id: group.id,
    name: group.name,
    initials: groupInitials(group.name),
    description: group.description,
    exam: group.examId ? { id: group.examId, name: MOCK_EXAM_NAMES[group.examId] ?? '' } : null,
    visibility: group.visibility,
    status: group.status,
    memberCount: group.members.length,
    memberLimit: group.memberLimit,
    isFull: isFull(group),
    myRole: role,
    conversationId: role ? group.conversationId : null,
    createdAt: new Date(group.createdAt).toISOString(),
  };
}

function abilitiesOf(group: StoredGroup): GroupAbilities {
  const role = roleOf(group);
  const isActive = group.status === 'active';
  const leads = isActive && (role === 'owner' || role === 'moderator');
  const owns = isActive && role === 'owner';
  return {
    edit: leads,
    delete: role === 'owner',
    invite: leads,
    removeMembers: leads,
    changeRoles: owns,
    transfer: owns,
    join: role === null && isActive && group.visibility === 'open' && !isFull(group),
    leave: role !== null,
    write: role !== null && isActive,
  };
}

const ROLE_ORDER: Record<GroupRole, number> = { owner: 0, moderator: 1, member: 2 };

function detailOf(group: StoredGroup): GroupDetail {
  const role = roleOf(group);
  const owner = group.members.find((member) => member.role === 'owner');
  const leads = role === 'owner' || role === 'moderator';
  return {
    ...summaryOf(group),
    owner: owner ? mockPerson(owner.userId) : null,
    // Only members see who is in it.
    members: role
      ? [...group.members]
          .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.joinedAt - b.joinedAt)
          .map((member) => ({
            ...mockPerson(member.userId),
            role: member.role,
            joinedAt: new Date(member.joinedAt).toISOString(),
            isMe: member.userId === MOCK_ME_ID,
          }))
      : [],
    myInvitationId: myInvitation(group)?.id ?? null,
    pendingInvitations: leads
      ? pendingOf(group).map((invitation) => ({
          id: invitation.id,
          invitee: mockPerson(invitation.userId),
          invitedBy: mockPerson(invitation.invitedBy),
          createdAt: new Date(invitation.createdAt).toISOString(),
        }))
      : [],
    can: abilitiesOf(group),
  };
}

export function createMockGroupsApi({
  latencyMs = 300,
  now = () => Date.now(),
}: Options = {}): GroupsApi {
  const groups = () => mockGroupsState(now()).groups;

  const find = (id: string): StoredGroup => {
    const found = groups().find((entry) => entry.id === id);
    if (!found) throw notFound();
    return found;
  };

  /** Members see it; others see an active open group or one they're invited to. */
  const visible = (id: string): StoredGroup => {
    const found = find(id);
    if (roleOf(found)) return found;
    if (found.status === 'active' && (found.visibility === 'open' || myInvitation(found))) {
      return found;
    }
    throw notFound();
  };

  const member = (id: string): { group: StoredGroup; role: GroupRole } => {
    const found = find(id);
    const role = roleOf(found);
    if (!role) throw notFound();
    return { group: found, role };
  };

  const active = (group: StoredGroup) => {
    if (group.status !== 'active') throw suspended();
  };

  const owned = () =>
    groups().filter((entry) => roleOf(entry) === 'owner' && entry.members.length > 0).length;

  const cantCreateReason = (): CantCreateReason | null => {
    const { emailVerified, isPlus } = standing();
    if (!emailVerified) return 'emailNotVerified';
    if (!isPlus) return 'planRequired';
    if (owned() >= GROUP_RULES.maxOwnedGroups) return 'groupLimit';
    return null;
  };

  const requireVerified = () => {
    if (!standing().emailVerified) {
      throw fail(403, CODES.emailNotVerified, 'Confirm your email address first.');
    }
  };

  const requireRoom = (group: StoredGroup, extra: number) => {
    const spotsLeft = group.memberLimit - group.members.length - pendingOf(group).length;
    if (spotsLeft < extra) {
      throw fail(409, CODES.full, 'This group is full.', {
        memberLimit: group.memberLimit,
        spotsLeft: Math.max(0, spotsLeft),
      });
    }
  };

  const requireMembershipRoom = () => {
    const count = groups().filter((entry) => roleOf(entry)).length;
    if (count >= MEMBERSHIP_LIMIT) {
      throw fail(409, CODES.membershipLimit, 'You’re in the most groups you can join.', {
        limit: MEMBERSHIP_LIMIT,
      });
    }
  };

  const addMe = (group: StoredGroup) => {
    group.members.push({ userId: MOCK_ME_ID, role: 'member', joinedAt: now() });
    group.removedIds.delete(MOCK_ME_ID);
  };

  const checkFields = (fields: {
    name?: string;
    description?: string | null;
    examId?: string | null;
    visibility: string;
  }) => {
    if (fields.name !== undefined) {
      const name = fields.name.trim();
      if (name.length < GROUP_RULES.nameMin || name.length > GROUP_RULES.nameMax) {
        throw invalid('name', 'length', 'Give the group a name of 3 to 60 characters.');
      }
    }
    if ((fields.description ?? '').trim().length > GROUP_RULES.descriptionMax) {
      throw invalid('description', 'length', 'Keep the description to 500 characters.');
    }
    if (fields.visibility === 'open' && !fields.examId) {
      throw invalid('examId', 'required', 'Choose the exam this open group prepares for.');
    }
    if (fields.examId && !MOCK_EXAM_NAMES[fields.examId]) {
      throw invalid('examId', 'unknown', 'Choose an exam from the list.');
    }
  };

  const respond = <T>(answer: () => T): Promise<T> =>
    new Promise((resolve, reject) => {
      setTimeout(() => {
        try {
          resolve(structuredClone(answer()));
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      }, latencyMs);
    });

  const deleteGroup = (group: StoredGroup) => {
    const state = mockGroupsState(now());
    state.groups = state.groups.filter((entry) => entry.id !== group.id);
  };

  /** The candidate leaves; the last member leaving deletes the group. */
  const removeMe = (group: StoredGroup) => {
    group.members = group.members.filter((entry) => entry.userId !== MOCK_ME_ID);
    if (group.members.length === 0) deleteGroup(group);
  };

  return {
    mine: () =>
      respond(() => {
        const mine = groups()
          .filter((entry) => roleOf(entry))
          .sort((a, b) => {
            const joined = (group: StoredGroup) =>
              group.members.find((entry) => entry.userId === MOCK_ME_ID)?.joinedAt ?? 0;
            return joined(b) - joined(a);
          });
        const reason = cantCreateReason();
        return {
          items: mine.map(summaryOf),
          canCreate: reason === null,
          cantCreateReason: reason,
          ownedCount: owned(),
          ownedLimit: GROUP_RULES.maxOwnedGroups,
          invitationsCount: groups().filter(
            (entry) => entry.status === 'active' && myInvitation(entry),
          ).length,
        };
      }),

    discover: (query = {}) =>
      respond(() => {
        if (query.examId && !/^[a-z0-9-]{1,120}$/.test(query.examId)) {
          throw invalid('examId', 'format', 'Choose an exam from the list.');
        }
        const exams = query.examId ? [query.examId] : MOCK_MY_EXAM_IDS;
        const forExams = groups().filter(
          (entry) =>
            entry.status === 'active' && entry.examId !== null && exams.includes(entry.examId),
        );
        const bySize = (a: StoredGroup, b: StoredGroup) => b.members.length - a.members.length;
        const others = forExams
          .filter((entry) => entry.visibility === 'open' && !roleOf(entry))
          .sort(bySize);
        // includeJoined: the groups they are in first (invite-only too), as the API does.
        const joined = query.includeJoined
          ? forExams.filter((entry) => roleOf(entry)).sort(bySize)
          : [];
        const found = [...joined, ...others];
        const page = Math.max(1, query.page ?? 1);
        const size = GROUP_RULES.discoverPageSize;
        return {
          items: found.slice((page - 1) * size, page * size).map(summaryOf),
          total: found.length,
          page,
          pageSize: size,
        };
      }),

    invitations: () =>
      respond(() =>
        groups()
          .filter((entry) => entry.status === 'active')
          .flatMap((entry) => {
            const invitation = myInvitation(entry);
            return invitation ? [{ invitation, group: entry }] : [];
          })
          .sort((a, b) => b.invitation.createdAt - a.invitation.createdAt)
          .map(({ invitation, group }) => ({
            id: invitation.id,
            group: summaryOf(group),
            invitedBy: mockPerson(invitation.invitedBy),
            createdAt: new Date(invitation.createdAt).toISOString(),
          })),
      ),

    create: (input) =>
      respond(() => {
        const reason = cantCreateReason();
        if (reason === 'emailNotVerified') requireVerified();
        if (reason === 'planRequired') {
          throw fail(403, CODES.planRequired, 'Creating a study group is part of StudiPod Plus.');
        }
        if (reason === 'groupLimit') {
          throw fail(409, CODES.limitReached, 'You can own up to 10 study groups.', {
            limit: GROUP_RULES.maxOwnedGroups,
          });
        }
        checkFields(input);
        const created: StoredGroup = {
          id: newMockId('g'),
          name: input.name.trim(),
          description: input.description?.trim() || null,
          examId: input.examId ?? null,
          visibility: input.visibility,
          status: 'active',
          createdAt: now(),
          memberLimit: GROUP_RULES.memberLimit,
          members: [{ userId: MOCK_ME_ID, role: 'owner', joinedAt: now() }],
          invitations: [],
          removedIds: new Set(),
          reportedBy: new Set(),
          conversationId: newMockId('c-group'),
          seedMessages: [],
        };
        mockGroupsState(now()).groups.unshift(created);
        return detailOf(created);
      }),

    accept: (invitationId) =>
      respond(() => {
        const found = groups().find((entry) =>
          entry.invitations.some((invitation) => invitation.id === invitationId),
        );
        const invitation = found?.invitations.find((entry) => entry.id === invitationId);
        if (!found || !invitation || invitation.userId !== MOCK_ME_ID) {
          throw fail(404, CODES.notFound, 'We couldn’t find this invitation.');
        }
        if (invitation.status !== 'pending') {
          throw fail(409, CODES.invitationClosed, 'This invitation was already answered.');
        }
        requireVerified();
        active(found);
        requireMembershipRoom();
        invitation.status = 'accepted';
        addMe(found);
        return detailOf(found);
      }),

    decline: (invitationId) =>
      respond(() => {
        const invitation = groups()
          .flatMap((entry) => entry.invitations)
          .find((entry) => entry.id === invitationId && entry.userId === MOCK_ME_ID);
        if (!invitation) throw fail(404, CODES.notFound, 'We couldn’t find this invitation.');
        if (invitation.status !== 'pending') {
          throw fail(409, CODES.invitationClosed, 'This invitation was already answered.');
        }
        invitation.status = 'declined';
      }),

    detail: (id) => respond(() => detailOf(visible(id))),

    update: (id, change) =>
      respond(() => {
        const { group } = member(id);
        if (!abilitiesOf(group).edit) {
          if (group.status !== 'active') throw suspended();
          throw notAllowed();
        }
        const next = {
          name: change.name ?? group.name,
          description: change.description === undefined ? group.description : change.description,
          examId: change.examId === undefined ? group.examId : change.examId,
          visibility: change.visibility ?? group.visibility,
        };
        checkFields({ ...next, name: change.name });
        group.name = next.name.trim();
        group.description = next.description?.trim() || null;
        group.examId = next.examId;
        group.visibility = next.visibility;
        return detailOf(group);
      }),

    remove: (id) =>
      respond(() => {
        const { group, role } = member(id);
        if (role !== 'owner') throw notAllowed();
        deleteGroup(group);
      }),

    join: (id) =>
      respond(() => {
        // Like the API: an invite-only group answers "invite only", not "not found".
        const group = find(id);
        if (roleOf(group)) throw fail(409, CODES.alreadyMember, 'You’re already in this group.');
        requireVerified();
        active(group);
        const invitation = myInvitation(group);
        if (!invitation && group.visibility !== 'open') {
          throw fail(403, CODES.inviteOnly, 'This group is invite only.');
        }
        if (!invitation && group.removedIds.has(MOCK_ME_ID)) {
          throw fail(403, CODES.removed, 'You were removed from this group.');
        }
        if (!invitation) requireRoom(group, 1);
        requireMembershipRoom();
        if (invitation) invitation.status = 'accepted';
        addMe(group);
        return detailOf(group);
      }),

    leave: (id) =>
      respond(() => {
        const { group, role } = member(id);
        if (role === 'owner' && group.members.length > 1) {
          throw fail(
            409,
            CODES.ownerMustTransfer,
            'Hand the group to another member before you leave, or delete it.',
          );
        }
        removeMe(group);
      }),

    invite: (id, userIds) =>
      respond((): InviteResult => {
        const { group } = member(id);
        active(group);
        if (!abilitiesOf(group).invite) throw notAllowed();
        if (userIds.length < 1 || userIds.length > GROUP_RULES.maxInvitesPerRequest) {
          throw invalid('userIds', 'size', 'Invite 1 to 20 people at a time.');
        }
        const skipped: InviteResult['skipped'] = [];
        const accepted: string[] = [];
        for (const userId of new Set(userIds)) {
          const reason: InviteSkipReason | null = roleOf(group, userId)
            ? 'alreadyMember'
            : pendingOf(group).some((invitation) => invitation.userId === userId)
              ? 'alreadyInvited'
              : MOCK_PARTNER_IDS.includes(userId)
                ? null
                : 'notPartner';
          if (reason) skipped.push({ userId, reason });
          else accepted.push(userId);
        }
        requireRoom(group, accepted.length);
        const invited = accepted.map((userId) => {
          const invitationId = newMockId('gi');
          group.invitations.push({
            id: invitationId,
            userId,
            invitedBy: MOCK_ME_ID,
            createdAt: now(),
            status: 'pending',
          });
          return { invitationId, userId };
        });
        return { invited, skipped };
      }),

    cancelInvitation: (id, invitationId) =>
      respond(() => {
        const { group } = member(id);
        if (!abilitiesOf(group).invite) throw notAllowed();
        const invitation = group.invitations.find((entry) => entry.id === invitationId);
        if (!invitation) throw fail(404, CODES.notFound, 'We couldn’t find this invitation.');
        if (invitation.status !== 'pending') {
          throw fail(409, CODES.invitationClosed, 'This invitation was already withdrawn.');
        }
        invitation.status = 'withdrawn';
      }),

    removeMember: (id, userId) =>
      respond(() => {
        const { group, role } = member(id);
        active(group);
        const target = roleOf(group, userId);
        if (!target) throw fail(404, CODES.notFound, 'This person isn’t in the group.');
        const isAllowed =
          userId !== MOCK_ME_ID &&
          (role === 'owner' || (role === 'moderator' && target === 'member'));
        if (!isAllowed) throw notAllowed();
        group.members = group.members.filter((entry) => entry.userId !== userId);
        group.removedIds.add(userId);
      }),

    changeRole: (id, userId, nextRole) =>
      respond(() => {
        const { group, role } = member(id);
        active(group);
        if (role !== 'owner') throw notAllowed();
        const target = group.members.find((entry) => entry.userId === userId);
        if (!target) throw fail(404, CODES.notFound, 'This person isn’t in the group.');
        if (target.role === 'owner') throw notAllowed();
        target.role = nextRole;
        return detailOf(group);
      }),

    transfer: (id, userId) =>
      respond(() => {
        const { group, role } = member(id);
        active(group);
        if (role !== 'owner') throw notAllowed();
        const target = group.members.find((entry) => entry.userId === userId);
        if (!target || userId === MOCK_ME_ID) {
          throw fail(404, CODES.notFound, 'This person isn’t in the group.');
        }
        const me = group.members.find((entry) => entry.userId === MOCK_ME_ID);
        if (me) me.role = 'moderator';
        target.role = 'owner';
        return detailOf(group);
      }),

    report: (id, report) =>
      respond(() => {
        const group = visible(id);
        const role = roleOf(group);
        if (role === 'owner') {
          throw fail(403, CODES.ownerCannotReport, 'You can’t report a group you own.');
        }
        // Visitors can only report an open group that is active.
        if (!role && (group.visibility !== 'open' || group.status !== 'active')) throw notFound();
        checkReport(report);
        if (group.reportedBy.has(MOCK_ME_ID)) {
          throw fail(409, CODES.alreadyReported, 'You’ve already reported this group.');
        }
        group.reportedBy.add(MOCK_ME_ID);
        if (report.alsoLeave && role) removeMe(group);
      }),
  };
}

/** The same checks as the API: a known reason, and details for Something else (500 at most). */
function checkReport(report: GroupReport): void {
  if (!(GROUP_REPORT_REASONS as readonly string[]).includes(report.reason)) {
    throw invalid('reason', 'invalid', 'Choose why you’re reporting this group.');
  }
  const details = report.details?.trim() ?? '';
  if (report.reason === 'other' && !details) {
    throw invalid('details', 'required', 'Tell us what’s wrong with this group.');
  }
  if (details.length > GROUP_RULES.reportDetailsMax) {
    throw invalid('details', 'tooLong', 'Keep the details to 500 characters.');
  }
}
