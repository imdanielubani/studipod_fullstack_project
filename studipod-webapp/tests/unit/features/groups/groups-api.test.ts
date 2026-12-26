import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { phoneHeaderForPath } from '@/features/app-shell/lib/page-header';
import { candidateSchema } from '@/features/authentication/api/session-request';
import { GROUPS_ERROR_CODES, type GroupDetail, type GroupsApi } from '@/features/groups/api';
import {
  discoverSearch,
  groupDetailSchema,
  GROUPS_ENDPOINTS,
  myGroupsSchema,
} from '@/features/groups/api/http-groups-api';
import { createMockGroupsApi } from '../../../support/mocks/groups/mock-groups-api';
import {
  groupInitials,
  MOCK_ME_ID,
  MOCK_MY_EXAM_IDS,
  mockGroupsState,
  resetMockGroupsState,
} from '../../../support/mocks/groups/mock-groups-state';
import { validateGroupForm } from '@/features/groups/components/group-form-dialog';
import {
  canReportGroup,
  memberActions,
  mustTransferBeforeLeaving,
} from '@/features/groups/lib/group-abilities';
import {
  fieldIssues,
  groupProblemOf,
  problemKey,
  problemValues,
} from '@/features/groups/lib/group-problems';
import { ApiError } from '@/lib/api/api-error';
import { useSessionStore } from '@/stores/session-store';

const AT = '2026-12-12T10:00:00.000Z';

const summary = {
  id: 'g-1',
  name: 'Final FRCA, Sep 2027',
  initials: 'FF',
  description: null,
  exam: { id: 'gb-final-frca', name: 'Final FRCA' },
  visibility: 'open',
  status: 'active',
  memberCount: 6,
  memberLimit: 50,
  isFull: false,
  myRole: null,
  conversationId: null,
  createdAt: AT,
};

const NO_ABILITIES = {
  edit: false,
  delete: false,
  invite: false,
  removeMembers: false,
  changeRoles: false,
  transfer: false,
  join: true,
  leave: false,
  write: false,
};

function signIn(plan: 'free' | 'plus', emailVerified = true) {
  useSessionStore.setState({
    session: {
      accessToken: 'token',
      accessTokenExpiresAt: '2030-01-01T00:00:00.000Z',
      candidate: {
        id: '0192f0c4-0000-7000-8000-000000000001',
        email: 'daniel.ubani@nhs.net',
        firstName: 'Daniel',
        lastName: 'Ubani',
        emailVerified,
        onboardingCompleted: true,
        homeIntroSeen: true,
        plan,
      },
    },
  } as never);
}

const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return error instanceof ApiError ? error.code : 'not an ApiError';
  }
  return 'resolved';
};

describe('Groups API schemas', () => {
  it('reads a visitor’s view: summary, owner and count, no member list', () => {
    const parsed = groupDetailSchema.parse({
      ...summary,
      owner: {
        id: 'chidi',
        fullName: 'Chidi Okafor',
        firstName: 'Chidi',
        initials: 'CO',
        avatarUrl: null,
      },
      can: NO_ABILITIES,
    });
    expect(parsed.members).toEqual([]);
    expect(parsed.pendingInvitations).toEqual([]);
    expect(parsed.myInvitationId).toBeNull();
    expect(parsed.owner?.fullName).toBe('Chidi Okafor');
  });

  it('refuses an unknown reason for not creating', () => {
    expect(() =>
      myGroupsSchema.parse({
        items: [],
        canCreate: false,
        cantCreateReason: 'tooManyCats',
        ownedCount: 0,
        ownedLimit: 10,
        invitationsCount: 0,
      }),
    ).toThrow();
  });

  it('asks Discover for one exam and later pages only', () => {
    expect(discoverSearch()).toBe('');
    expect(discoverSearch({ examId: 'gb-final-frca', page: 2 })).toBe(
      '?examId=gb-final-frca&page=2',
    );
    expect(discoverSearch({ page: 1 })).toBe('');
    expect(discoverSearch({ includeJoined: true })).toBe('?includeJoined=true');
    expect(discoverSearch({ includeJoined: false })).toBe('');
  });

  it('reads a session from an API before plans as Free', () => {
    const candidate = candidateSchema.parse({
      id: 'c1',
      email: 'amara.okafor@example.com',
      firstName: 'Amara',
      lastName: 'Okafor',
      emailVerified: true,
      onboardingCompleted: true,
    });
    expect(candidate.plan).toBe('free');
  });

  it('gives initials from the first two words, like the API', () => {
    expect(groupInitials('Final FRCA, Sep 2027')).toBe('FF');
    expect(groupInitials('pharmacology')).toBe('P');
    expect(groupInitials('2027 ICM viva')).toBe('IV');
  });
});

describe('the phone top bar', () => {
  it('keeps the tab bar on Groups and pushes a group’s page over it', () => {
    expect(phoneHeaderForPath('/groups')).toEqual({ backHref: '/home', hasTabBar: true });
    expect(phoneHeaderForPath('/groups/g-1')).toEqual({ backHref: '/groups', hasTabBar: false });
  });
});

describe('Groups problems', () => {
  it('names each refusal in the screens’ words', () => {
    const error = (code: string, meta: Record<string, unknown> = {}) =>
      new ApiError({ status: 409, code, message: 'No', meta });
    expect(groupProblemOf(error(GROUPS_ERROR_CODES.removed))).toBe('removed');
    expect(groupProblemOf(error(GROUPS_ERROR_CODES.membershipLimit))).toBe('membershipLimit');
    expect(problemValues(error(GROUPS_ERROR_CODES.membershipLimit, { limit: 50 })).limit).toBe(50);
    expect(problemKey(error(GROUPS_ERROR_CODES.full, { spotsLeft: 2 }))).toBe('fullSpots');
    expect(problemKey(error(GROUPS_ERROR_CODES.full, { spotsLeft: 0 }))).toBe('full');
    expect(groupProblemOf(new ApiError({ status: 0, code: 'network', message: '' }))).toBe(
      'offline',
    );
    expect(groupProblemOf(new Error('boom'))).toBe('other');
  });

  it('maps the API’s field errors onto the form', () => {
    const error = new ApiError({
      status: 400,
      code: GROUPS_ERROR_CODES.validationFailed,
      message: 'Check the form',
      fieldErrors: [
        { field: 'name', issue: 'too_short' },
        { field: 'other', issue: 'x' },
      ],
    });
    expect(fieldIssues(error)).toEqual({ name: 'too_short' });
  });
});

describe('the group form', () => {
  it('needs a 3 to 60 character name, and an exam for an open group', () => {
    const errors = validateGroupForm({
      name: 'ab',
      description: '',
      examId: '',
      visibility: 'open',
    });
    expect(errors.name).toBeTruthy();
    expect(errors.examId).toBeTruthy();
    expect(
      validateGroupForm({
        name: 'Pharmacology circle',
        description: '',
        examId: '',
        visibility: 'inviteOnly',
      }),
    ).toEqual({});
    expect(
      validateGroupForm({
        name: 'Pharmacology circle',
        description: 'x'.repeat(501),
        examId: '',
        visibility: 'inviteOnly',
      }).description,
    ).toBeTruthy();
  });
});

describe('what the candidate can do to a member', () => {
  const group = (role: 'owner' | 'moderator', can: Partial<GroupDetail['can']>): GroupDetail => ({
    ...(summary as unknown as GroupDetail),
    myRole: role,
    owner: null,
    members: [],
    myInvitationId: null,
    pendingInvitations: [],
    can: { ...NO_ABILITIES, join: false, leave: true, write: true, ...can },
  });
  const member = (role: 'owner' | 'moderator' | 'member', isMe = false) => ({
    id: `u-${role}`,
    fullName: 'Sarah Kelly',
    firstName: 'Sarah',
    initials: 'SK',
    avatarUrl: null,
    role,
    joinedAt: AT,
    isMe,
  });

  it('lets the owner change roles, hand on and remove anyone', () => {
    const owner = group('owner', { changeRoles: true, transfer: true, removeMembers: true });
    expect(memberActions(owner, member('member'))).toEqual([
      'makeModerator',
      'makeOwner',
      'removeMember',
    ]);
    expect(memberActions(owner, member('moderator'))).toEqual([
      'removeModerator',
      'makeOwner',
      'removeMember',
    ]);
    expect(memberActions(owner, member('owner'))).toEqual([]);
    expect(memberActions(owner, member('member', true))).toEqual([]);
  });

  it('lets moderators remove plain members only', () => {
    const moderator = group('moderator', { removeMembers: true });
    expect(memberActions(moderator, member('member'))).toEqual(['removeMember']);
    expect(memberActions(moderator, member('moderator'))).toEqual([]);
  });

  it('asks an owner with others in the group to hand it on before leaving', () => {
    expect(mustTransferBeforeLeaving(group('owner', {}))).toBe(true);
    expect(mustTransferBeforeLeaving({ ...group('owner', {}), memberCount: 1 })).toBe(false);
    expect(mustTransferBeforeLeaving(group('moderator', {}))).toBe(false);
  });
});

describe('the mock Groups API', () => {
  let api: GroupsApi;

  beforeEach(() => {
    resetMockGroupsState();
    signIn('plus');
    api = createMockGroupsApi({ latencyMs: 0 });
  });

  afterEach(() => {
    useSessionStore.setState({ session: null } as never);
  });

  it('lists the seeded groups, an invitation and the create rights', async () => {
    const mine = await api.mine();
    expect(mine.items.map((group) => group.id)).toEqual(
      expect.arrayContaining(['g-final-frca-sep-2027', 'g-pharmacology-circle', 'g-night-shift']),
    );
    expect(mine.canCreate).toBe(true);
    expect(mine.invitationsCount).toBe(1);
    expect((await api.invitations())[0]?.group.id).toBe('g-icm-viva');
  });

  it('lists my own groups first in Discover only when asked to include them', async () => {
    const plain = await api.discover();
    expect(plain.items.every((group) => group.myRole === null)).toBe(true);
    expect(plain.items.some((group) => group.visibility === 'inviteOnly')).toBe(false);

    const withMine = await api.discover({ includeJoined: true });
    // Mine: active, for my exams (invite-only included).
    const mineIds = (await api.mine()).items
      .filter(
        (group) =>
          group.status === 'active' && group.exam && MOCK_MY_EXAM_IDS.includes(group.exam.id),
      )
      .map((group) => group.id);
    expect(mineIds).toContain('g-pharmacology-circle');
    const leading = withMine.items.slice(0, mineIds.length);
    expect(leading.map((group) => group.id).sort()).toEqual([...mineIds].sort());
    expect(leading.every((group) => group.myRole !== null)).toBe(true);
    expect(withMine.items.slice(mineIds.length).every((group) => group.myRole === null)).toBe(true);
    expect(withMine.total).toBe(plain.total + mineIds.length);
  });

  it('needs Plus and a confirmed email to create a group', async () => {
    signIn('free');
    expect((await api.mine()).cantCreateReason).toBe('planRequired');
    expect(await codeOf(api.create({ name: 'Viva club', visibility: 'inviteOnly' }))).toBe(
      GROUPS_ERROR_CODES.planRequired,
    );
    signIn('plus', false);
    expect((await api.mine()).cantCreateReason).toBe('emailNotVerified');
    expect(await codeOf(api.create({ name: 'Viva club', visibility: 'inviteOnly' }))).toBe(
      GROUPS_ERROR_CODES.emailNotVerified,
    );
  });

  it('creates a group with the candidate as owner and its chat', async () => {
    const created = await api.create({
      name: 'Viva club',
      visibility: 'open',
      examId: 'gb-final-frca',
    });
    expect(created.myRole).toBe('owner');
    expect(created.conversationId).toBeTruthy();
    expect(created.members).toHaveLength(1);
    expect(created.can.delete).toBe(true);
  });

  it('refuses an open group without an exam, field by field', async () => {
    const error = await api.create({ name: 'Viva club', visibility: 'open' }).catch((e) => e);
    expect(fieldIssues(error)).toHaveProperty('examId');
  });

  it('shows visitors no member list, then the members once they join', async () => {
    const visiting = await api.detail('g-physics-club');
    expect(visiting.myRole).toBeNull();
    expect(visiting.members).toEqual([]);
    expect(visiting.owner).not.toBeNull();
    expect(visiting.can.join).toBe(true);
    const joined = await api.join('g-physics-club');
    expect(joined.myRole).toBe('member');
    expect(joined.members.length).toBe(joined.memberCount);
  });

  it('refuses joining an invite-only group, a full group, or after being removed', async () => {
    // Without the invitation (declined), an invite-only group can't be joined.
    await api.decline('gi-me-icm');
    expect(await codeOf(api.join('g-icm-viva'))).toBe(GROUPS_ERROR_CODES.inviteOnly);
    expect(await codeOf(api.join('g-soe-evenings'))).toBe(GROUPS_ERROR_CODES.full);
    const physics = mockGroupsState().groups.find((group) => group.id === 'g-physics-club');
    physics?.removedIds.add(MOCK_ME_ID);
    expect(await codeOf(api.join('g-physics-club'))).toBe(GROUPS_ERROR_CODES.removed);
  });

  it('accepts an invitation into an invite-only group', async () => {
    const joined = await api.accept('gi-me-icm');
    expect(joined.myRole).toBe('member');
    expect((await api.invitations()).length).toBe(0);
  });

  it('asks an owner to hand the group on before leaving', async () => {
    expect(await codeOf(api.leave('g-pharmacology-circle'))).toBe(
      GROUPS_ERROR_CODES.ownerMustTransfer,
    );
    const handedOn = await api.transfer('g-pharmacology-circle', 'grace');
    expect(handedOn.myRole).toBe('moderator');
    await api.leave('g-pharmacology-circle');
    expect((await api.mine()).items.some((g) => g.id === 'g-pharmacology-circle')).toBe(false);
  });

  it('refuses a candidate already in the most groups they can join', async () => {
    const groups = mockGroupsState().groups;
    const template = groups[0];
    if (!template) throw new Error('no seed');
    for (let index = 0; index < 50; index += 1) {
      groups.push({
        ...structuredClone(template),
        id: `g-extra-${index}`,
        conversationId: `c-extra-${index}`,
        members: [{ userId: MOCK_ME_ID, role: 'member', joinedAt: 0 }],
      });
    }
    expect(await codeOf(api.join('g-physics-club'))).toBe(GROUPS_ERROR_CODES.membershipLimit);
  });

  it('lets only the owner change roles', async () => {
    const changed = await api.changeRole('g-pharmacology-circle', 'grace', 'moderator');
    expect(changed.members.find((member) => member.id === 'grace')?.role).toBe('moderator');
    expect(await codeOf(api.changeRole('g-final-frca-sep-2027', 'rahul', 'moderator'))).toBe(
      GROUPS_ERROR_CODES.notAllowed,
    );
  });

  it('keeps a suspended group read-only', async () => {
    const detail = await api.detail('g-night-shift');
    expect(detail.status).toBe('suspended');
    expect(detail.can.write).toBe(false);
    expect(detail.can.invite).toBe(false);
  });

  it('skips partners already in the group or invited', async () => {
    const result = await api.invite('g-pharmacology-circle', ['grace', 'ben', 'chidi']);
    expect(result.invited.map((entry) => entry.userId)).toEqual(['chidi']);
    expect(result.skipped).toEqual(
      expect.arrayContaining([
        { userId: 'grace', reason: 'alreadyMember' },
        { userId: 'ben', reason: 'alreadyInvited' },
      ]),
    );
  });
});

describe('Report group', () => {
  let api: GroupsApi;

  beforeEach(() => {
    resetMockGroupsState();
    signIn('plus');
    api = createMockGroupsApi({ latencyMs: 0 });
  });

  afterEach(() => {
    useSessionStore.setState({ session: null } as never);
  });

  it('is offered to members who aren’t the owner and to visitors of an open, active group', () => {
    const base = { visibility: 'open', status: 'active' } as const;
    expect(canReportGroup({ ...base, myRole: 'member' })).toBe(true);
    expect(canReportGroup({ ...base, myRole: 'moderator' })).toBe(true);
    expect(canReportGroup({ ...base, myRole: 'owner' })).toBe(false);
    expect(canReportGroup({ ...base, myRole: null })).toBe(true);
    expect(canReportGroup({ ...base, myRole: null, visibility: 'inviteOnly' })).toBe(false);
    expect(canReportGroup({ ...base, myRole: null, status: 'suspended' })).toBe(false);
    expect(canReportGroup({ ...base, myRole: 'member', status: 'suspended' })).toBe(true);
  });

  it('posts to the group’s report route', () => {
    expect(GROUPS_ENDPOINTS.report('g 1')).toBe('/groups/g%201/report');
  });

  it('names an earlier report and the owner’s refusal', () => {
    const error = (code: string) => new ApiError({ status: 409, code, message: 'No' });
    expect(groupProblemOf(error(GROUPS_ERROR_CODES.alreadyReported))).toBe('alreadyReported');
    expect(groupProblemOf(error(GROUPS_ERROR_CODES.ownerCannotReport))).toBe('ownerCannotReport');
  });

  it('takes one report per candidate, then answers already reported', async () => {
    await api.report('g-final-frca-sep-2027', { reason: 'spam' });
    expect(await codeOf(api.report('g-final-frca-sep-2027', { reason: 'offensive' }))).toBe(
      GROUPS_ERROR_CODES.alreadyReported,
    );
    expect((await api.detail('g-final-frca-sep-2027')).myRole).toBe('member');
  });

  it('refuses the owner, and visitors to an invite-only group', async () => {
    expect(await codeOf(api.report('g-pharmacology-circle', { reason: 'spam' }))).toBe(
      GROUPS_ERROR_CODES.ownerCannotReport,
    );
    expect(await codeOf(api.report('g-icm-viva', { reason: 'spam' }))).toBe(
      GROUPS_ERROR_CODES.notFound,
    );
    expect(await codeOf(api.report('g-physics-club', { reason: 'harassment' }))).toBe('resolved');
  });

  it('needs details for Something else, up to 500 characters', async () => {
    expect(await codeOf(api.report('g-physics-club', { reason: 'other', details: '  ' }))).toBe(
      GROUPS_ERROR_CODES.validationFailed,
    );
    expect(
      await codeOf(api.report('g-physics-club', { reason: 'other', details: 'x'.repeat(501) })),
    ).toBe(GROUPS_ERROR_CODES.validationFailed);
    expect(
      await codeOf(api.report('g-physics-club', { reason: 'other', details: 'Selling answers' })),
    ).toBe('resolved');
  });

  it('leaves the group too when asked', async () => {
    await api.report('g-final-frca-sep-2027', { reason: 'harassment', alsoLeave: true });
    const group = mockGroupsState().groups.find((entry) => entry.id === 'g-final-frca-sep-2027');
    expect(group?.members.some((member) => member.userId === MOCK_ME_ID)).toBe(false);
  });
});
