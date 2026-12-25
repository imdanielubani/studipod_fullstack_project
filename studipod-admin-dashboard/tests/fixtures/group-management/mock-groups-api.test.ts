import { describe, expect, it } from 'vitest';

import { isApiError } from '@/services/http/api-error';

import {
  DEFAULT_GROUP_QUERY,
  GROUPS_ERROR_CODES,
  groupDetailSchema,
  groupPageSchema,
  groupsSummarySchema,
  type GroupListQuery,
} from '@/features/group-management/api/contract';
import { createMockGroupsApi } from '@tests/fixtures/group-management/mock-groups-api';
import { groupIdAt } from '@tests/fixtures/group-management/mock-groups-data';

const api = () => createMockGroupsApi({ latencyMs: 0 });
const query = (overrides: Partial<GroupListQuery> = {}): GroupListQuery => ({
  ...DEFAULT_GROUP_QUERY,
  ...overrides,
});

async function errorOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    if (isApiError(error)) return error;
    throw error;
  }
  throw new Error('Expected the call to fail');
}

/** The seeded groups by name. */
async function groupNamed(groups: ReturnType<typeof api>, name: string) {
  const page = await groups.listGroups(query({ search: name }));
  const row = page.items.find((item) => item.name === name);
  if (!row) throw new Error(`No group named ${name}`);
  return groups.getGroup(row.id);
}

describe('mock groups API: list', () => {
  it('returns pages that match the contract with counts by status', async () => {
    const page = await api().listGroups(query());
    expect(groupPageSchema.safeParse(page).success).toBe(true);
    expect(page.counts).toEqual({ all: 8, active: 6, suspended: 1, deleted: 1 });
    expect(page.items).toHaveLength(8);
    expect(page.pageSize).toBe(20);
    const created = page.items.map((g) => g.createdAt);
    expect([...created].sort().reverse()).toEqual(created);
  });

  it('filters by status while the counts keep the other filters', async () => {
    const page = await api().listGroups(query({ status: 'suspended', visibility: 'open' }));
    expect(page.items.map((g) => g.name)).toEqual(['AWS Solutions Architect weekend sprint']);
    expect(page.counts.all).toBe(page.counts.active + page.counts.suspended + page.counts.deleted);
    expect(page.counts.suspended).toBe(1);
  });

  it('filters by exam and visibility', async () => {
    const plab = await api().listGroups(query({ examId: 'plab-1' }));
    expect(plab.items.every((g) => g.exam?.id === 'plab-1')).toBe(true);
    expect(plab.total).toBe(2);
    const inviteOnly = await api().listGroups(query({ visibility: 'inviteOnly' }));
    expect(inviteOnly.items.every((g) => g.visibility === 'inviteOnly')).toBe(true);
  });

  it('searches by group name, owner name, exact email and user reference', async () => {
    const groups = api();
    const byName = await groups.listGroups(query({ search: 'lagos' }));
    expect(byName.items.map((g) => g.name)).toEqual(['PLAB 1 Lagos circle']);

    const owner = byName.items[0]!.owner!;
    const byOwner = await groups.listGroups(query({ search: owner.fullName.toLowerCase() }));
    expect(byOwner.items.some((g) => g.id === byName.items[0]!.id)).toBe(true);

    const byReference = await groups.listGroups(query({ search: owner.reference }));
    expect(byReference.items.map((g) => g.owner?.id)).toContain(owner.id);

    const partialEmail = await groups.listGroups(query({ search: 'gmail.com@' }));
    expect(partialEmail.total).toBe(0);
  });

  it('rejects a search longer than 100 characters', async () => {
    const error = await errorOf(api().listGroups(query({ search: 'x'.repeat(101) })));
    expect(error.code).toBe(GROUPS_ERROR_CODES.validation);
  });

  it('pages with the page size it was given', async () => {
    const groups = createMockGroupsApi({ latencyMs: 0, pageSize: 3 });
    const second = await groups.listGroups(query({ page: 2 }));
    expect(second.items).toHaveLength(3);
    expect(second.total).toBe(8);
    expect(second.pageSize).toBe(3);
  });
});

describe('mock groups API: detail and changes', () => {
  it('returns a group that matches the contract, with reports and history', async () => {
    const group = await groupNamed(api(), 'AWS Solutions Architect weekend sprint');
    expect(groupDetailSchema.safeParse(group).success).toBe(true);
    expect(group.status).toBe('suspended');
    expect(group.suspension?.reason).toBeTruthy();
    expect(group.reports[0]?.caseId).toMatch(/^case_/);
    expect(group.history.some((e) => e.kind === 'memberRemoved')).toBe(true);
    expect(group.members[0]?.role).toBe('owner');
  });

  it('answers 404 for an unknown group', async () => {
    const error = await errorOf(api().getGroup('missing'));
    expect(error.status).toBe(404);
  });

  it('suspends an active group, then restores it, recording each with the reason', async () => {
    const groups = api();
    const group = await groupNamed(groups, 'Morning study hall');
    const suspended = await groups.suspend(group.id, '  Spam links in the chat  ');
    expect(suspended.status).toBe('suspended');
    expect(suspended.suspension?.reason).toBe('Spam links in the chat');
    expect(suspended.history[0]).toMatchObject({
      kind: 'suspended',
      reason: 'Spam links in the chat',
      administrator: { fullName: 'Daniel Ubani' },
    });

    const restored = await groups.restore(group.id, 'Owner cleaned up');
    expect(restored.status).toBe('active');
    expect(restored.suspension).toBeNull();
    expect(restored.history[0]?.kind).toBe('restored');
  });

  it('refuses changes that the status does not allow', async () => {
    const groups = api();
    const active = await groupNamed(groups, 'Morning study hall');
    expect((await errorOf(groups.restore(active.id, 'why'))).code).toBe(
      GROUPS_ERROR_CODES.invalidState,
    );
    const deleted = await groupNamed(groups, 'PLAB 1 mock exam marathon');
    expect((await errorOf(groups.suspend(deleted.id, 'why'))).code).toBe(
      GROUPS_ERROR_CODES.invalidState,
    );
    expect((await errorOf(groups.deleteGroup(deleted.id, 'why'))).code).toBe(
      GROUPS_ERROR_CODES.invalidState,
    );
  });

  it('needs a reason of up to 1,000 characters', async () => {
    const groups = api();
    const id = groupIdAt(0);
    expect((await errorOf(groups.suspend(id, '   '))).code).toBe(GROUPS_ERROR_CODES.validation);
    expect((await errorOf(groups.suspend(id, 'x'.repeat(1001)))).code).toBe(
      GROUPS_ERROR_CODES.validation,
    );
  });

  it('deletes a group: members stay, pending invitations are cancelled', async () => {
    const groups = api();
    const group = await groupNamed(groups, 'Final NMC CBT, March 2027');
    const deleted = await groups.deleteGroup(group.id, 'Asked by the owner');
    expect(deleted.status).toBe('deleted');
    expect(deleted.deletedAt).not.toBeNull();
    expect(deleted.pendingInvitationsCount).toBe(0);
    expect(deleted.members).toHaveLength(group.members.length);
  });

  it('removes a member but never the owner', async () => {
    const groups = api();
    const group = await groupNamed(groups, 'Final NMC CBT, March 2027');
    const owner = group.members.find((m) => m.role === 'owner')!;
    const member = group.members.find((m) => m.role !== 'owner')!;

    expect((await errorOf(groups.removeMember(group.id, owner.id, 'why'))).code).toBe(
      GROUPS_ERROR_CODES.invalidState,
    );
    const after = await groups.removeMember(group.id, member.id, 'Harassing members');
    expect(after.members.some((m) => m.id === member.id)).toBe(false);
    expect(after.memberCount).toBe(group.memberCount - 1);
    expect(after.history[0]).toMatchObject({
      kind: 'memberRemoved',
      subject: { id: member.id },
    });
    expect((await errorOf(groups.removeMember(group.id, member.id, 'again'))).status).toBe(404);
  });

  it('transfers ownership: the previous owner becomes a moderator', async () => {
    const groups = api();
    const group = await groupNamed(groups, 'Final NMC CBT, March 2027');
    const previous = group.members.find((m) => m.role === 'owner')!;
    const next = group.members.find((m) => m.role === 'member')!;

    expect((await errorOf(groups.transfer(group.id, previous.id, 'why'))).code).toBe(
      GROUPS_ERROR_CODES.invalidState,
    );
    const after = await groups.transfer(group.id, next.id, 'Owner left StudiPod');
    expect(after.owner?.id).toBe(next.id);
    expect(after.members[0]).toMatchObject({ id: next.id, role: 'owner' });
    expect(after.members.find((m) => m.id === previous.id)?.role).toBe('moderator');
    expect(after.history[0]?.kind).toBe('ownershipTransferred');
  });
});

describe('mock groups API: group reports', () => {
  it('seeds reports about the group, newest first, counted while open', async () => {
    const groups = api();
    const group = await groupNamed(groups, 'Final NMC CBT, March 2027');
    expect(groupDetailSchema.parse(group).groupReports).toHaveLength(2);
    expect(group.groupReports.map((r) => r.status)).toEqual(['open', 'resolved']);
    expect(group.groupReports[1]).toMatchObject({
      resolvedBy: { fullName: 'Kemi Adeyemi' },
      resolutionNote: expect.any(String),
    });
    expect(group.openReportCount).toBe(1);
  });

  it('resolves an open report with a note and lowers the open count', async () => {
    const groups = api();
    const group = await groupNamed(groups, 'Final NMC CBT, March 2027');
    const open = group.groupReports[0]!;
    const before = groupsSummarySchema.parse(await groups.getSummary()).openReports;
    expect(before).toBeGreaterThan(0);
    await groups.resolveReport(group.id, open.id, '  Description changed by the owner. ');
    expect(await groups.getSummary()).toEqual({ openReports: before - 1 });
    const after = await groups.getGroup(group.id);
    expect(after.openReportCount).toBe(0);
    expect(after.groupReports[0]).toMatchObject({
      status: 'resolved',
      resolvedBy: { fullName: 'Daniel Ubani' },
      resolutionNote: 'Description changed by the owner.',
      resolvedAt: expect.any(String),
    });

    const again = await errorOf(groups.resolveReport(group.id, open.id, 'Twice'));
    expect(again).toMatchObject({ status: 409, code: GROUPS_ERROR_CODES.alreadyResolved });
  });

  it('needs a note of 1 to 500 characters and an existing report', async () => {
    const groups = api();
    const group = await groupNamed(groups, 'Final NMC CBT, March 2027');
    const open = group.groupReports[0]!;
    expect(await errorOf(groups.resolveReport(group.id, open.id, '   '))).toMatchObject({
      status: 400,
      code: GROUPS_ERROR_CODES.validation,
    });
    expect(await errorOf(groups.resolveReport(group.id, open.id, 'x'.repeat(501)))).toMatchObject({
      status: 400,
    });
    expect(await errorOf(groups.resolveReport(group.id, 'missing', 'Note'))).toMatchObject({
      status: 404,
    });
    expect(await errorOf(groups.resolveReport('missing', open.id, 'Note'))).toMatchObject({
      status: 404,
    });
  });
});
