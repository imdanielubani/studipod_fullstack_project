import { describe, expect, it } from 'vitest';

import { createMockRolesApi } from '@tests/fixtures/role-management/mock-roles-api';

import {
  DEFAULT_ADMINISTRATOR_QUERY,
  TEAM_ERROR_CODES as CODES,
} from '@/features/administrator-management/api/contract';
import {
  createMockAdministratorsApi,
  createMockInvitationsApi,
} from '@tests/fixtures/administrator-management/mock-administrators-api';
import {
  ME_ID,
  SUPER_ADMIN_ROLE_ID,
} from '@tests/fixtures/administrator-management/mock-team-data';
import {
  MOCK_TEAM_CODE,
  MockTeamStore,
} from '@tests/fixtures/administrator-management/mock-team-store';

function setup() {
  const store = new MockTeamStore();
  return {
    store,
    api: createMockAdministratorsApi({ latencyMs: 0, store }),
    roles: createMockRolesApi({ latencyMs: 0, store }),
  };
}

const codeOf = (error: unknown) => (error as { code: string }).code;

describe('mock administrators API', () => {
  it('lists newest first with counts per status', async () => {
    const { api } = setup();
    const page = await api.listAdministrators(DEFAULT_ADMINISTRATOR_QUERY);
    expect(page.counts).toEqual({ all: 9, active: 5, invited: 2, suspended: 1, noRole: 1 });
    expect(page.items[0]?.fullName).toBe('Kemi Adeyemi');
    const invited = await api.listAdministrators({
      ...DEFAULT_ADMINISTRATOR_QUERY,
      status: 'invited',
    });
    expect(invited.items.map((row) => row.status)).toEqual(['invited', 'invited']);
    expect(invited.items.find((row) => row.fullName === 'Ibrahim Musa')?.invite?.expired).toBe(
      true,
    );
  });

  it('invites someone only after the emailed code', async () => {
    const { api } = setup();
    const challenge = await api.invite({
      firstName: 'Zainab',
      lastName: 'Lawal',
      email: 'Zainab.Lawal@studipod.com',
      roleId: 'role-moderator',
    });
    await expect(api.confirmChallenge(challenge.challengeId, '000000')).rejects.toMatchObject({
      code: CODES.codeIncorrect,
      meta: { attemptsRemaining: 4 },
    });
    const result = await api.confirmChallenge(challenge.challengeId, MOCK_TEAM_CODE);
    expect(result.purpose).toBe('invite');
    const person = await api.getAdministrator(result.administratorId ?? '');
    expect(person).toMatchObject({ status: 'invited', email: 'zainab.lawal@studipod.com' });
    await expect(api.confirmChallenge(challenge.challengeId, MOCK_TEAM_CODE)).rejects.toMatchObject(
      { code: CODES.challengeExpired },
    );
  });

  it('rejects other domains and existing administrators', async () => {
    const { api } = setup();
    const base = { firstName: 'A', lastName: 'B', roleId: 'role-moderator' };
    await expect(api.invite({ ...base, email: 'a@gmail.com' })).rejects.toMatchObject({
      code: CODES.validation,
    });
    await expect(api.invite({ ...base, email: 'tunde.bakare@studipod.com' })).rejects.toMatchObject(
      { code: CODES.emailTaken },
    );
  });

  it('keeps the guard rails: not yourself, always an active Super Admin', async () => {
    const { api, store } = setup();
    await expect(api.change({ kind: 'suspend', id: ME_ID, reason: 'x' })).rejects.toMatchObject({
      code: CODES.notYourself,
    });
    // Amara is the other Super Admin; once Daniel is the only one, Amara's peer protection holds.
    store.administrator(ME_ID).roleIds = ['role-moderator'];
    const error = await api
      .change({ kind: 'suspend', id: 'adm-amara', reason: 'x' })
      .catch((caught: unknown) => caught);
    expect(codeOf(error)).toBe(CODES.lastSuperAdmin);
  });

  it('answers what the viewer can do for each person', async () => {
    const { api } = setup();
    expect((await api.getAdministrator(ME_ID)).can).toMatchObject({
      changeRole: false,
      suspend: false,
      remove: false,
    });
    expect((await api.getAdministrator('adm-fatima')).can).toMatchObject({
      reactivate: true,
      suspend: false,
    });
    expect((await api.getAdministrator('adm-kemi')).can).toMatchObject({
      resendInvite: true,
      revokeInvite: true,
      changeRole: false,
    });
  });

  it('changes a role, suspends and revokes an invitation', async () => {
    const { api, roles } = setup();
    const change = await api.change({
      kind: 'changeRole',
      id: 'adm-grace',
      roleId: 'role-support-agent',
      reason: 'Joined support',
    });
    await api.confirmChallenge(change.challengeId, MOCK_TEAM_CODE);
    expect((await api.getAdministrator('adm-grace')).status).toBe('active');
    expect((await roles.getRole('role-support-agent')).memberCount).toBe(3);

    const suspend = await api.change({ kind: 'suspend', id: 'adm-tunde', reason: 'Leave' });
    await api.confirmChallenge(suspend.challengeId, MOCK_TEAM_CODE);
    expect((await api.getAdministrator('adm-tunde')).suspendedReason).toBe('Leave');

    await api.revokeInvite('adm-kemi');
    await expect(api.getAdministrator('adm-kemi')).rejects.toMatchObject({ code: CODES.notFound });
    await expect(api.resendInvite('adm-tunde')).rejects.toMatchObject({
      code: CODES.invalidState,
    });
  });

  it('keeps Super Admin on the seeded Super Admins', async () => {
    const { store } = setup();
    expect(store.activeSuperAdmins().map((a) => a.id)).toEqual([ME_ID, 'adm-amara']);
    expect(store.role(SUPER_ADMIN_ROLE_ID).isSystem).toBe(true);
  });
});

describe('mock invitations API', () => {
  it('validates, rejects unknown links and the policy test link', async () => {
    const api = createMockInvitationsApi({ latencyMs: 0 });
    await expect(api.validateInvitation('valid-invite')).resolves.toMatchObject({
      firstName: 'Kemi',
      invitedBy: 'Daniel Ubani',
    });
    await expect(api.validateInvitation('nope')).rejects.toMatchObject({
      code: CODES.resetLinkInvalid,
    });
    await expect(api.acceptInvitation('policy-invite', 'x')).rejects.toMatchObject({
      code: CODES.passwordPolicy,
    });
    await api.acceptInvitation('valid-invite', 'A long passphrase!');
    await expect(api.validateInvitation('valid-invite')).rejects.toMatchObject({
      code: CODES.resetLinkInvalid,
    });
  });
});
