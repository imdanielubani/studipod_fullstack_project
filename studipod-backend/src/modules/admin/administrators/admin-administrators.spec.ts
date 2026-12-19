import { AdministratorStatus } from '../../../database/prisma/generated/client';
import { actionsFor, statusOf } from './admin-administrators.service';

const SUPER_ROLE = { id: 'r1', key: 'super-admin', name: 'Super Admin', isSystem: true };
const AGENT_ROLE = { id: 'r2', key: 'support-agent', name: 'Support Agent', isSystem: false };
const superViewer = { id: 'me', roles: ['super-admin'], permissions: ['admins.manage'] };
const leadViewer = { id: 'me', roles: ['team-lead'], permissions: ['admins.manage'] };

describe('statusOf', () => {
  it.each([
    [{ status: AdministratorStatus.DISABLED, passwordHash: 'h', roles: [1] }, 'suspended'],
    [{ status: AdministratorStatus.ACTIVE, passwordHash: null, roles: [1] }, 'invited'],
    [{ status: AdministratorStatus.ACTIVE, passwordHash: 'h', roles: [] }, 'no_role'],
    [{ status: AdministratorStatus.ACTIVE, passwordHash: 'h', roles: [1] }, 'active'],
  ])('%j is %s', (record, status) => {
    expect(statusOf(record)).toBe(status);
  });
});

describe('actionsFor', () => {
  it('offers nothing without admins.manage', () => {
    const can = actionsFor(
      { id: 'me', roles: [], permissions: ['admins.view'] },
      { id: 'x', status: 'active', roles: [AGENT_ROLE] },
      false,
    );
    expect(Object.values(can).every((value) => !value)).toBe(true);
  });

  it('never offers changes to yourself', () => {
    const can = actionsFor(superViewer, { id: 'me', status: 'active', roles: [SUPER_ROLE] }, false);
    expect(can.changeRole || can.suspend || can.remove).toBe(false);
  });

  it('protects the only active Super Admin and Super Admins from others', () => {
    const lastSuper = actionsFor(
      superViewer,
      { id: 'x', status: 'active', roles: [SUPER_ROLE] },
      true,
    );
    expect(lastSuper).toMatchObject({ changeRole: false, suspend: false, remove: false });
    const another = actionsFor(
      superViewer,
      { id: 'x', status: 'active', roles: [SUPER_ROLE] },
      false,
    );
    expect(another).toMatchObject({ changeRole: true, suspend: true, remove: true });
    const byLead = actionsFor(
      leadViewer,
      { id: 'x', status: 'active', roles: [SUPER_ROLE] },
      false,
    );
    expect(byLead).toMatchObject({ changeRole: false, suspend: false, remove: false });
  });

  it('matches actions to the status', () => {
    expect(
      actionsFor(leadViewer, { id: 'x', status: 'suspended', roles: [AGENT_ROLE] }, false),
    ).toEqual({
      changeRole: false,
      suspend: false,
      reactivate: true,
      remove: true,
      resendInvite: false,
      revokeInvite: false,
    });
    expect(
      actionsFor(leadViewer, { id: 'x', status: 'invited', roles: [AGENT_ROLE] }, false),
    ).toEqual({
      changeRole: true,
      suspend: false,
      reactivate: false,
      remove: false,
      resendInvite: true,
      revokeInvite: true,
    });
  });
});
