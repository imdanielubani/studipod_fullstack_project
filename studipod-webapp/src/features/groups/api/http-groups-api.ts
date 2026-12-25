import { z } from 'zod';

import { withAccessToken } from '@/features/authentication/api/session-request';
import { apiRequest } from '@/lib/api/http-client';

import {
  CANT_CREATE_REASONS,
  GROUP_ROLES,
  GROUP_STATUSES,
  GROUP_VISIBILITIES,
  INVITE_SKIP_REASONS,
  type DiscoverGroupsPage,
  type DiscoverGroupsQuery,
  type GroupDetail,
  type GroupInvitation,
  type GroupPerson,
  type GroupsApi,
  type GroupSummary,
  type InviteResult,
  type MyGroups,
} from './contract';

/** Groups routes of studipod-backend, relative to NEXT_PUBLIC_API_URL. */
export const GROUPS_ENDPOINTS = {
  mine: '/groups',
  discover: '/groups/discover',
  invitations: '/groups/invitations',
  accept: (id: string) => `/groups/invitations/${encodeURIComponent(id)}/accept`,
  decline: (id: string) => `/groups/invitations/${encodeURIComponent(id)}/decline`,
  group: (id: string) => `/groups/${encodeURIComponent(id)}`,
  join: (id: string) => `/groups/${encodeURIComponent(id)}/join`,
  leave: (id: string) => `/groups/${encodeURIComponent(id)}/leave`,
  invite: (id: string) => `/groups/${encodeURIComponent(id)}/invitations`,
  invitation: (id: string, invitationId: string) =>
    `/groups/${encodeURIComponent(id)}/invitations/${encodeURIComponent(invitationId)}`,
  member: (id: string, userId: string) =>
    `/groups/${encodeURIComponent(id)}/members/${encodeURIComponent(userId)}`,
  transfer: (id: string) => `/groups/${encodeURIComponent(id)}/transfer`,
  report: (id: string) => `/groups/${encodeURIComponent(id)}/report`,
} as const;

const isoDate = z.iso.datetime({ offset: true });

const personSchema = z.object({
  id: z.string().min(1),
  fullName: z.string(),
  firstName: z.string(),
  initials: z.string(),
  avatarUrl: z.string().nullable(),
}) satisfies z.ZodType<GroupPerson>;

export const groupSummarySchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  initials: z.string(),
  description: z.string().nullable(),
  exam: z.object({ id: z.string(), name: z.string() }).nullable(),
  visibility: z.enum(GROUP_VISIBILITIES),
  status: z.enum(GROUP_STATUSES),
  memberCount: z.number().int().nonnegative(),
  memberLimit: z.number().int().positive(),
  isFull: z.boolean(),
  myRole: z.enum(GROUP_ROLES).nullable(),
  conversationId: z.string().nullable(),
  createdAt: isoDate,
}) satisfies z.ZodType<GroupSummary>;

const abilitiesSchema = z.object({
  edit: z.boolean(),
  delete: z.boolean(),
  invite: z.boolean(),
  removeMembers: z.boolean(),
  changeRoles: z.boolean(),
  transfer: z.boolean(),
  join: z.boolean(),
  leave: z.boolean(),
  write: z.boolean(),
});

// Members and invitations are only sent to people who may see them: missing means none.
export const groupDetailSchema = groupSummarySchema.extend({
  owner: personSchema.nullable().default(null),
  members: z
    .array(
      personSchema.extend({
        role: z.enum(GROUP_ROLES),
        joinedAt: isoDate,
        isMe: z.boolean(),
      }),
    )
    .default([]),
  myInvitationId: z.string().nullable().default(null),
  pendingInvitations: z
    .array(
      z.object({
        id: z.string().min(1),
        invitee: personSchema,
        invitedBy: personSchema.nullable(),
        createdAt: isoDate,
      }),
    )
    .default([]),
  can: abilitiesSchema,
}) satisfies z.ZodType<GroupDetail>;

export const myGroupsSchema = z.object({
  items: z.array(groupSummarySchema),
  canCreate: z.boolean(),
  cantCreateReason: z.enum(CANT_CREATE_REASONS).nullable(),
  ownedCount: z.number().int().nonnegative(),
  // The plan's limit: 0 on Free (creating a group needs a paid plan).
  ownedLimit: z.number().int().nonnegative(),
  invitationsCount: z.number().int().nonnegative(),
}) satisfies z.ZodType<MyGroups>;

export const discoverPageSchema = z.object({
  items: z.array(groupSummarySchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
}) satisfies z.ZodType<DiscoverGroupsPage>;

export const invitationSchema = z.object({
  id: z.string().min(1),
  group: groupSummarySchema,
  invitedBy: personSchema.nullable(),
  createdAt: isoDate,
}) satisfies z.ZodType<GroupInvitation>;

const invitationListSchema = z.object({ items: z.array(invitationSchema) });

export const inviteResultSchema = z.object({
  invited: z.array(z.object({ invitationId: z.string().min(1), userId: z.string().min(1) })),
  skipped: z.array(z.object({ userId: z.string().min(1), reason: z.enum(INVITE_SKIP_REASONS) })),
}) satisfies z.ZodType<InviteResult>;

/** `?examId=…&page=…&includeJoined=true` for Discover. */
export function discoverSearch(query: DiscoverGroupsQuery = {}): string {
  const params = new URLSearchParams();
  if (query.examId) params.set('examId', query.examId);
  if (query.page && query.page > 1) params.set('page', String(query.page));
  if (query.includeJoined) params.set('includeJoined', 'true');
  const search = params.toString();
  return search ? `?${search}` : '';
}

export function createHttpGroupsApi(baseUrl: string): GroupsApi {
  const call = <T>(
    path: string,
    schema: z.ZodType<T> | null,
    init: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown } = {},
  ) =>
    withAccessToken(baseUrl, (accessToken) =>
      apiRequest(baseUrl, path, { ...init, schema, accessToken }),
    );
  const none = async (path: string, method: 'POST' | 'DELETE', body?: unknown) => {
    await call(path, null, body === undefined ? { method } : { method, body });
  };

  return {
    mine: () => call(GROUPS_ENDPOINTS.mine, myGroupsSchema),
    discover: (query) =>
      call(`${GROUPS_ENDPOINTS.discover}${discoverSearch(query)}`, discoverPageSchema),
    invitations: async () => (await call(GROUPS_ENDPOINTS.invitations, invitationListSchema)).items,
    create: (group) =>
      call(GROUPS_ENDPOINTS.mine, groupDetailSchema, { method: 'POST', body: group }),
    accept: (id) => call(GROUPS_ENDPOINTS.accept(id), groupDetailSchema, { method: 'POST' }),
    decline: (id) => none(GROUPS_ENDPOINTS.decline(id), 'POST'),
    detail: (id) => call(GROUPS_ENDPOINTS.group(id), groupDetailSchema),
    update: (id, change) =>
      call(GROUPS_ENDPOINTS.group(id), groupDetailSchema, { method: 'PATCH', body: change }),
    remove: (id) => none(GROUPS_ENDPOINTS.group(id), 'DELETE'),
    join: (id) => call(GROUPS_ENDPOINTS.join(id), groupDetailSchema, { method: 'POST' }),
    leave: (id) => none(GROUPS_ENDPOINTS.leave(id), 'POST'),
    invite: (id, userIds) =>
      call(GROUPS_ENDPOINTS.invite(id), inviteResultSchema, {
        method: 'POST',
        body: { userIds },
      }),
    cancelInvitation: (id, invitationId) =>
      none(GROUPS_ENDPOINTS.invitation(id, invitationId), 'DELETE'),
    removeMember: (id, userId) => none(GROUPS_ENDPOINTS.member(id, userId), 'DELETE'),
    changeRole: (id, userId, role) =>
      call(GROUPS_ENDPOINTS.member(id, userId), groupDetailSchema, {
        method: 'PATCH',
        body: { role },
      }),
    transfer: (id, userId) =>
      call(GROUPS_ENDPOINTS.transfer(id), groupDetailSchema, {
        method: 'POST',
        body: { userId },
      }),
    report: (id, report) => none(GROUPS_ENDPOINTS.report(id), 'POST', report),
  };
}
