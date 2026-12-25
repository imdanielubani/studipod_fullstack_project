import { ApiError } from '@/services/http/api-error';

import {
  GROUPS_ERROR_CODES as CODES,
  GROUPS_LIMITS,
  type GroupDetail,
  type GroupEventKind,
  type GroupListQuery,
  type GroupRow,
  type GroupsApi,
  type GroupStatus,
} from '@/features/group-management/api/contract';
import {
  ADMINISTRATORS,
  emailOf,
  seedGroups,
} from '@tests/fixtures/group-management/mock-groups-data';

/**
 * Test-only study groups API. Data lives in memory for
 * the page load and follows the backend's rules: 20 groups a page, newest first; suspend
 * only an active group, restore only a suspended one; nothing changes on a deleted group;
 * the group admin can't be removed (change the group admin first); every change needs a reason.
 */
const DEFAULT_LATENCY_MS = 400;
const PAGE_SIZE = 20;
const ME = ADMINISTRATORS.daniel;

function fail(status: number, code: string, message: string): never {
  throw new ApiError({ status, code, message, requestId: 'mock_req' });
}

const invalidState = (message: string) => fail(409, CODES.invalidState, message);
const groupNotFound = () => fail(404, CODES.notFound, 'We couldn’t find this group.');

function checkNote(note: string): string {
  const trimmed = note.trim();
  if (!trimmed || trimmed.length > GROUPS_LIMITS.resolutionNote) {
    throw new ApiError({
      status: 400,
      code: CODES.validation,
      message: 'Some fields are missing or invalid.',
      requestId: 'mock_req',
      fieldErrors: [{ field: 'note', issue: trimmed ? 'tooLong' : 'required' }],
    });
  }
  return trimmed;
}

function checkReason(reason: string): string {
  const trimmed = reason.trim();
  if (!trimmed || trimmed.length > GROUPS_LIMITS.reason) {
    throw new ApiError({
      status: 400,
      code: CODES.validation,
      message: 'Some fields are missing or invalid.',
      requestId: 'mock_req',
      fieldErrors: [{ field: 'reason', issue: trimmed ? 'tooLong' : 'required' }],
    });
  }
  return trimmed;
}

const rowOf = (group: GroupDetail): GroupRow => ({
  id: group.id,
  name: group.name,
  initials: group.initials,
  exam: group.exam,
  visibility: group.visibility,
  status: group.status,
  owner: group.owner,
  memberCount: group.memberCount,
  memberLimit: group.memberLimit,
  openReportCount: group.openReportCount,
  createdAt: group.createdAt,
});

/** Group name, or the owner's name (every word), email (exactly) or usr_ reference. */
function matchesSearch(group: GroupDetail, search: string): boolean {
  const term = search.trim().toLowerCase();
  if (!term) return true;
  if (group.name.toLowerCase().includes(term)) return true;
  const owner = group.owner;
  if (!owner) return false;
  if (term.startsWith('usr_')) return owner.reference.endsWith(term.slice(4));
  if (term.includes('@')) return emailOf(owner.id)?.toLowerCase() === term;
  const name = owner.fullName.toLowerCase();
  return term.split(/\s+/).every((word) => name.includes(word));
}

export function createMockGroupsApi({
  latencyMs = DEFAULT_LATENCY_MS,
  pageSize = PAGE_SIZE,
}: { latencyMs?: number; pageSize?: number } = {}): GroupsApi {
  const wait = () => new Promise((resolve) => setTimeout(resolve, latencyMs));
  let groups = seedGroups(Date.now());

  const find = (id: string): GroupDetail => groups.find((g) => g.id === id) ?? groupNotFound();
  const findLive = (id: string): GroupDetail => {
    const group = find(id);
    if (group.status === 'deleted') invalidState('This group was deleted.');
    return group;
  };
  const memberOf = (group: GroupDetail, userId: string) =>
    group.members.find((m) => m.id === userId) ??
    fail(404, CODES.notFound, 'This person isn’t in the group.');

  /** Saves the change with a history entry by this administrator; returns the group. */
  const save = (
    group: GroupDetail,
    change: Partial<GroupDetail>,
    kind: GroupEventKind,
    reason: string,
    subjectId: string | null = null,
  ): GroupDetail => {
    const at = new Date().toISOString();
    const subject = subjectId ? (group.members.find((m) => m.id === subjectId) ?? null) : null;
    const next: GroupDetail = {
      ...group,
      ...change,
      updatedAt: at,
      history: [
        {
          id: `${group.id}-${kind}-${Date.now()}`,
          kind,
          actor: null,
          administrator: ME,
          subject: subject
            ? {
                id: subject.id,
                fullName: subject.fullName,
                initials: subject.initials,
                photoUrl: subject.photoUrl,
                reference: subject.reference,
              }
            : null,
          reason,
          at,
        },
        ...group.history,
      ],
    };
    groups = groups.map((g) => (g.id === group.id ? next : g));
    return next;
  };

  return {
    async getSummary() {
      await wait();
      const openReports = groups.reduce(
        (total, group) => total + group.groupReports.filter((r) => r.status === 'open').length,
        0,
      );
      return { openReports };
    },

    async listGroups(query: GroupListQuery) {
      await wait();
      if (query.search.trim().length > GROUPS_LIMITS.search) {
        fail(400, CODES.validation, 'Some fields are missing or invalid.');
      }
      const base = groups
        .filter((g) => !query.examId || g.exam?.id === query.examId)
        .filter((g) => !query.visibility || g.visibility === query.visibility)
        .filter((g) => matchesSearch(g, query.search))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const inStatus = base.filter((g) => query.status === 'all' || g.status === query.status);
      const count = (status: GroupStatus) => base.filter((g) => g.status === status).length;
      const start = (query.page - 1) * pageSize;
      return {
        items: inStatus.slice(start, start + pageSize).map(rowOf),
        total: inStatus.length,
        page: query.page,
        pageSize,
        counts: {
          all: base.length,
          active: count('active'),
          suspended: count('suspended'),
          deleted: count('deleted'),
        },
      };
    },

    async getGroup(id) {
      await wait();
      return find(id);
    },

    async suspend(id, reason) {
      await wait();
      const why = checkReason(reason);
      const group = find(id);
      if (group.status !== 'active') invalidState('Only an active group can be suspended.');
      return save(
        group,
        { status: 'suspended', suspension: { at: new Date().toISOString(), reason: why } },
        'suspended',
        why,
      );
    },

    async restore(id, reason) {
      await wait();
      const why = checkReason(reason);
      const group = find(id);
      if (group.status !== 'suspended') invalidState('Only a suspended group can be restored.');
      return save(group, { status: 'active', suspension: null }, 'restored', why);
    },

    async deleteGroup(id, reason) {
      await wait();
      const why = checkReason(reason);
      const group = findLive(id);
      return save(
        group,
        { status: 'deleted', deletedAt: new Date().toISOString(), pendingInvitationsCount: 0 },
        'deleted',
        why,
      );
    },

    async removeMember(id, userId, reason) {
      await wait();
      const why = checkReason(reason);
      const group = findLive(id);
      const member = memberOf(group, userId);
      if (member.role === 'owner') invalidState('Change the group admin before removing them.');
      const removed = save(group, {}, 'memberRemoved', why, userId);
      const members = removed.members.filter((m) => m.id !== userId);
      const next = { ...removed, members, memberCount: members.length };
      groups = groups.map((g) => (g.id === id ? next : g));
      return next;
    },

    async transfer(id, userId, reason) {
      await wait();
      const why = checkReason(reason);
      const group = findLive(id);
      const member = memberOf(group, userId);
      if (member.role === 'owner') invalidState('This person is already the group admin.');
      const members = group.members
        .map((m) => {
          if (m.id === userId) return { ...m, role: 'owner' as const };
          if (m.role === 'owner') return { ...m, role: 'moderator' as const };
          return m;
        })
        .sort((a, b) => rank(a.role) - rank(b.role) || a.joinedAt.localeCompare(b.joinedAt));
      const owner = members[0];
      return save(
        group,
        {
          members,
          owner: owner
            ? {
                id: owner.id,
                fullName: owner.fullName,
                initials: owner.initials,
                photoUrl: owner.photoUrl,
                reference: owner.reference,
              }
            : null,
        },
        'ownershipTransferred',
        why,
        userId,
      );
    },

    async resolveReport(id, reportId, note) {
      await wait();
      const why = checkNote(note);
      const group = find(id);
      const flag =
        group.groupReports.find((r) => r.id === reportId) ??
        fail(404, CODES.notFound, 'We couldn’t find this report.');
      if (flag.status === 'resolved') {
        fail(409, CODES.alreadyResolved, 'This report was already resolved.');
      }
      const resolved = {
        ...flag,
        status: 'resolved' as const,
        resolvedAt: new Date().toISOString(),
        resolvedBy: { id: ME.id, fullName: ME.fullName },
        resolutionNote: why,
      };
      const next: GroupDetail = {
        ...group,
        openReportCount: Math.max(0, group.openReportCount - 1),
        groupReports: group.groupReports.map((r) => (r.id === reportId ? resolved : r)),
      };
      groups = groups.map((g) => (g.id === id ? next : g));
    },
  };
}

const rank = (role: GroupDetail['members'][number]['role']) =>
  role === 'owner' ? 0 : role === 'moderator' ? 1 : 2;
