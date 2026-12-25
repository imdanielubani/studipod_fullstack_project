import {
  TEAM_ERROR_CODES as CODES,
  TEAM_LIMITS,
  type AdministratorChange,
  type AdministratorDetail,
  type AdministratorListQuery,
  type AdministratorPage,
  type AdministratorRow,
  type AdministratorsApi,
  type InvitationInfo,
  type InvitationsApi,
  type InviteInput,
  type TeamChallenge,
} from '@/features/administrator-management/api/contract';
import {
  ME_ID,
  SUPER_ADMIN_ROLE_ID,
  type MockAdministrator,
} from '@tests/fixtures/administrator-management/mock-team-data';
import {
  checkReason,
  fail,
  sharedMockTeam,
  validation,
  type MockTeamStore,
} from '@tests/fixtures/administrator-management/mock-team-store';

/**
 * Test-only administrators API. The signed-in mock
 * administrator is Daniel Ubani, a Super Admin. 20 a page, newest first. The emailed code is
 * always 123456.
 */
const DEFAULT_LATENCY_MS = 400;
const PAGE_SIZE = 20;
const DAY_MS = 86_400_000;

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function rowOf(store: MockTeamStore, admin: MockAdministrator): AdministratorRow {
  const expired =
    admin.inviteExpiresAt !== null && new Date(admin.inviteExpiresAt).getTime() <= Date.now();
  return {
    id: admin.id,
    fullName: `${admin.firstName} ${admin.lastName}`,
    initials: `${admin.firstName[0] ?? ''}${admin.lastName[0] ?? ''}`.toUpperCase(),
    email: admin.email,
    photoUrl: null,
    jobTitle: admin.jobTitle,
    status: admin.status,
    roles: admin.roleIds.map((id) => {
      const role = store.role(id);
      return { id: role.id, key: role.key, name: role.name, isSystem: role.isSystem };
    }),
    invite:
      admin.status === 'invited' && admin.inviteExpiresAt
        ? { expiresAt: admin.inviteExpiresAt, expired }
        : null,
    lastSignInAt: admin.lastSignInAt,
    lastActiveAt: admin.lastActiveAt,
    createdAt: admin.createdAt,
    isYou: admin.id === ME_ID,
  };
}

function detailOf(store: MockTeamStore, admin: MockAdministrator): AdministratorDetail {
  const row = rowOf(store, admin);
  const permissions = [
    ...new Set(admin.roleIds.flatMap((id) => store.role(id).permissions)),
  ].sort();
  const manage = store.myPermissions().has('admins.manage');
  const isMe = admin.id === ME_ID;
  const protectedSuper = store.isLastSuperAdmin(admin);
  const invitedBy = admin.invitedById
    ? store.administrators.find((a) => a.id === admin.invitedById)
    : undefined;
  const now = Date.now();
  return {
    ...row,
    permissions,
    invitedBy: invitedBy
      ? { id: invitedBy.id, fullName: `${invitedBy.firstName} ${invitedBy.lastName}` }
      : null,
    suspendedAt: admin.suspendedAt,
    suspendedReason: admin.suspendedReason,
    accessRequested: admin.accessRequested,
    sessions:
      admin.status === 'active' && admin.lastActiveAt
        ? [
            {
              id: `${admin.id}-s1`,
              device: 'Chrome on Windows',
              ipAddress: '102.89.34.12',
              location: 'Lagos, NG',
              createdAt: new Date(now - DAY_MS).toISOString(),
              lastUsedAt: admin.lastActiveAt,
            },
          ]
        : [],
    recentActivity:
      admin.status === 'active'
        ? [
            {
              id: `${admin.id}-a1`,
              summary: 'Signed in from Lagos, NG',
              outcome: 'success',
              createdAt: admin.lastSignInAt ?? admin.createdAt,
            },
          ]
        : [],
    can: {
      changeRole: manage && !isMe && admin.status !== 'invited' && !protectedSuper,
      suspend: manage && !isMe && admin.status === 'active' && !protectedSuper,
      reactivate: manage && !isMe && admin.status === 'suspended',
      remove: manage && !isMe && admin.status !== 'invited' && !protectedSuper,
      resendInvite: manage && admin.status === 'invited',
      revokeInvite: manage && admin.status === 'invited',
    },
  };
}

function matches(admin: MockAdministrator, term: string): boolean {
  if (!term) return true;
  const name = `${admin.firstName} ${admin.lastName}`.toLowerCase();
  return name.includes(term) || admin.email.includes(term);
}

function list(store: MockTeamStore, query: AdministratorListQuery): AdministratorPage {
  const term = query.search.trim().toLowerCase();
  if (term.length > TEAM_LIMITS.search) validation('q');
  const base = store.administrators
    .filter((a) => matches(a, term))
    .filter((a) => !query.roleId || a.roleIds.includes(query.roleId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const countOf = (status: MockAdministrator['status']) =>
    base.filter((a) => a.status === status).length;
  const shown = query.status === 'all' ? base : base.filter((a) => a.status === query.status);
  const start = (query.page - 1) * PAGE_SIZE;
  return {
    items: shown.slice(start, start + PAGE_SIZE).map((a) => rowOf(store, a)),
    total: shown.length,
    page: query.page,
    pageSize: PAGE_SIZE,
    counts: {
      all: base.length,
      active: countOf('active'),
      invited: countOf('invited'),
      suspended: countOf('suspended'),
      noRole: countOf('no_role'),
    },
  };
}

function invite(store: MockTeamStore, input: InviteInput): TeamChallenge {
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  if (!firstName || firstName.length > TEAM_LIMITS.name) validation('firstName');
  if (!lastName || lastName.length > TEAM_LIMITS.name) validation('lastName');
  const email = store.checkEmail(input.email);
  const role = store.role(input.roleId);
  store.checkGrantable(role.permissions);
  return store.challenge({
    purpose: 'invite',
    apply: () => {
      const id = store.nextId('adm');
      store.administrators.push({
        id,
        firstName,
        lastName,
        email,
        jobTitle: null,
        status: 'invited',
        roleIds: [role.id],
        inviteExpiresAt: store.inviteExpiry(),
        invitedById: ME_ID,
        suspendedAt: null,
        suspendedReason: null,
        accessRequested: false,
        lastSignInAt: null,
        lastActiveAt: null,
        createdAt: new Date().toISOString(),
      });
      return { purpose: 'invite', administratorId: id, roleId: role.id };
    },
  });
}

function change(store: MockTeamStore, request: AdministratorChange): TeamChallenge {
  const admin = store.administrator(request.id);
  store.checkTarget(admin);
  const reason = checkReason(request.reason);
  const result = { administratorId: admin.id, roleId: null };
  switch (request.kind) {
    case 'changeRole': {
      const role = store.role(request.roleId);
      if (admin.status === 'invited') fail(409, CODES.invalidState, 'They haven’t accepted yet.');
      if (store.isLastSuperAdmin(admin) && role.id !== SUPER_ADMIN_ROLE_ID) {
        fail(409, CODES.lastSuperAdmin, 'There must always be an active Super Admin.');
      }
      store.checkGrantable(role.permissions);
      return store.challenge({
        purpose: 'change_role',
        apply: () => {
          admin.roleIds = [role.id];
          if (admin.status === 'no_role') admin.status = 'active';
          admin.accessRequested = false;
          return { purpose: 'change_role', ...result, roleId: role.id };
        },
      });
    }
    case 'suspend':
      if (admin.status !== 'active') fail(409, CODES.invalidState, 'They aren’t active.');
      if (store.isLastSuperAdmin(admin)) {
        fail(409, CODES.lastSuperAdmin, 'There must always be an active Super Admin.');
      }
      return store.challenge({
        purpose: 'suspend',
        apply: () => {
          admin.status = 'suspended';
          admin.suspendedAt = new Date().toISOString();
          admin.suspendedReason = reason;
          return { purpose: 'suspend', ...result };
        },
      });
    case 'reactivate':
      if (admin.status !== 'suspended') fail(409, CODES.invalidState, 'They aren’t suspended.');
      return store.challenge({
        purpose: 'reactivate',
        apply: () => {
          admin.status = admin.roleIds.length > 0 ? 'active' : 'no_role';
          admin.suspendedAt = null;
          admin.suspendedReason = null;
          return { purpose: 'reactivate', ...result };
        },
      });
    case 'remove':
      if (store.isLastSuperAdmin(admin)) {
        fail(409, CODES.lastSuperAdmin, 'There must always be an active Super Admin.');
      }
      return store.challenge({
        purpose: 'remove',
        apply: () => {
          store.administrators.splice(store.administrators.indexOf(admin), 1);
          return { purpose: 'remove', ...result };
        },
      });
  }
}

export function createMockAdministratorsApi({
  latencyMs = DEFAULT_LATENCY_MS,
  store = sharedMockTeam(),
}: { latencyMs?: number; store?: MockTeamStore } = {}): AdministratorsApi {
  const run = async <T>(work: () => T): Promise<T> => {
    await delay(latencyMs);
    return work();
  };
  const invited = (id: string) => {
    const admin = store.administrator(id);
    if (admin.status !== 'invited') {
      fail(409, CODES.invalidState, 'They already accepted the invitation.');
    }
    return admin;
  };
  return {
    listAdministrators: (query) => run(() => list(store, query)),
    getAdministrator: (id) => run(() => detailOf(store, store.administrator(id))),
    invite: (input) => run(() => invite(store, input)),
    change: (request) => run(() => change(store, request)),
    resendInvite: (id) =>
      run(() => {
        const admin = invited(id);
        admin.inviteExpiresAt = store.inviteExpiry();
        return detailOf(store, admin);
      }),
    revokeInvite: (id) =>
      run(() => {
        const admin = invited(id);
        store.administrators.splice(store.administrators.indexOf(admin), 1);
      }),
    confirmChallenge: (challengeId, code) => run(() => store.confirm(challengeId, code)),
    resendChallenge: (challengeId) => run(() => store.resend(challengeId)),
  };
}

/** Mock invitation links: "valid-invite" works, "policy-invite" rejects any password. */
export const MOCK_INVITE_TOKENS = { valid: 'valid-invite', policy: 'policy-invite' } as const;

export function createMockInvitationsApi({
  latencyMs = DEFAULT_LATENCY_MS,
}: { latencyMs?: number } = {}): InvitationsApi {
  const info: InvitationInfo = {
    email: 'kemi.adeyemi@studipod.com',
    firstName: 'Kemi',
    lastName: 'Adeyemi',
    roles: ['Content Editor'],
    invitedBy: 'Daniel Ubani',
    expiresAt: new Date(Date.now() + 2 * DAY_MS).toISOString(),
  };
  const known = new Set<string>(Object.values(MOCK_INVITE_TOKENS));
  const check = (token: string) => {
    if (!known.has(token)) {
      fail(410, CODES.resetLinkInvalid, 'This link has expired or was already used.');
    }
  };
  return {
    validateInvitation: async (token) => {
      await delay(latencyMs);
      check(token);
      return info;
    },
    acceptInvitation: async (token) => {
      await delay(latencyMs);
      check(token);
      if (token === MOCK_INVITE_TOKENS.policy) {
        fail(422, CODES.passwordPolicy, 'Choose a different password.', { rule: 'BREACHED' });
      }
      known.delete(token);
    },
  };
}
