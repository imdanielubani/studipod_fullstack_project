import { z } from 'zod';

import {
  CASE_STATUSES,
  REASON_CATEGORIES,
  SEVERITIES,
} from '@/features/moderation-management/api/contract';

/**
 * Sidebar › Study groups. Implemented in studipod-backend under /api/v1/admin/groups.
 * Reading needs groups.view; every change needs groups.manage too, and a reason (up to
 * 1000 characters) that is written to the audit log and the group's history. Changes need
 * no emailed code. Message contents are never returned here.
 */
const enc = encodeURIComponent;

export const GROUP_STATUSES = ['active', 'suspended', 'deleted'] as const;
export type GroupStatus = (typeof GROUP_STATUSES)[number];

/** The status tabs: every group, or one status. */
export const GROUP_FILTERS = ['all', ...GROUP_STATUSES] as const;
export type GroupFilter = (typeof GROUP_FILTERS)[number];

export const GROUP_VISIBILITIES = ['open', 'inviteOnly'] as const;
export type GroupVisibility = (typeof GROUP_VISIBILITIES)[number];

export const GROUP_ROLES = ['owner', 'moderator', 'member'] as const;
export type GroupRole = (typeof GROUP_ROLES)[number];

export const GROUP_EVENT_KINDS = [
  'created',
  'updated',
  'suspended',
  'restored',
  'deleted',
  'ownershipTransferred',
  'memberRemoved',
] as const;
export type GroupEventKind = (typeof GROUP_EVENT_KINDS)[number];

/** What an administrator can do to a group (each needs a reason). */
export const GROUP_ACTIONS = ['suspend', 'restore', 'delete', 'removeMember', 'transfer'] as const;
export type GroupAction = (typeof GROUP_ACTIONS)[number];

/** Why a candidate reported a whole study group (its name, description or purpose). */
export const GROUP_REPORT_REASONS = ['spam', 'harassment', 'offensive', 'other'] as const;
export type GroupReportReason = (typeof GROUP_REPORT_REASONS)[number];

export const GROUP_REPORT_STATUSES = ['open', 'resolved'] as const;
export type GroupReportStatus = (typeof GROUP_REPORT_STATUSES)[number];

/** Limits the backend applies. */
export const GROUPS_LIMITS = { reason: 1000, search: 100, resolutionNote: 500 } as const;

/** Error codes the group screens branch on. */
export const GROUPS_ERROR_CODES = {
  notFound: 'NOT_FOUND',
  validation: 'VALIDATION_FAILED',
  invalidState: 'admin_groups.invalid_state',
  alreadyResolved: 'admin_groups.already_resolved',
} as const;

export type GroupListQuery = {
  status: GroupFilter;
  search: string;
  /** A catalogue exam id ("gb-final-frca"), or null for any exam. */
  examId: string | null;
  visibility: GroupVisibility | null;
  page: number;
};

export const DEFAULT_GROUP_QUERY: GroupListQuery = {
  status: 'all',
  search: '',
  examId: null,
  visibility: null,
  page: 1,
};

function listQuery({ status, search, examId, visibility, page }: GroupListQuery): string {
  const params = new URLSearchParams();
  const term = search.trim();
  if (term) params.set('search', term);
  if (status !== 'all') params.set('status', status);
  if (examId) params.set('examId', examId);
  if (visibility) params.set('visibility', visibility);
  if (page > 1) params.set('page', String(page));
  const text = params.toString();
  return text ? `?${text}` : '';
}

export const GROUPS_ENDPOINTS = {
  list: (query: GroupListQuery) => `admin/groups${listQuery(query)}`,
  summary: 'admin/groups/summary',
  group: (id: string) => `admin/groups/${enc(id)}`,
  suspend: (id: string) => `admin/groups/${enc(id)}/suspend`,
  restore: (id: string) => `admin/groups/${enc(id)}/restore`,
  delete: (id: string) => `admin/groups/${enc(id)}/delete`,
  removeMember: (id: string, userId: string) =>
    `admin/groups/${enc(id)}/members/${enc(userId)}/remove`,
  transfer: (id: string) => `admin/groups/${enc(id)}/transfer`,
  resolveReport: (id: string, reportId: string) =>
    `admin/groups/${enc(id)}/reports/${enc(reportId)}/resolve`,
} as const;

const iso = z.string();
const count = z.number().int().min(0);

export const groupPersonSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  initials: z.string(),
  /** Their profile photo; null (or left out by an older API) when they have none. */
  photoUrl: z.string().nullable().default(null),
  /** "usr_2f81c0aa". */
  reference: z.string(),
});
export type GroupPerson = z.infer<typeof groupPersonSchema>;

export const groupRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  initials: z.string(),
  exam: z.object({ id: z.string(), name: z.string() }).nullable(),
  visibility: z.enum(GROUP_VISIBILITIES),
  status: z.enum(GROUP_STATUSES),
  owner: groupPersonSchema.nullable(),
  memberCount: count,
  memberLimit: count,
  /** Moderation cases still open about messages in the group chat. */
  openReportCount: count,
  createdAt: iso,
});
export type GroupRow = z.infer<typeof groupRowSchema>;

/** The Study groups sidebar badge: candidates' reports about groups still open. */
export const groupsSummarySchema = z.object({ openReports: count });
export type GroupsSummary = z.infer<typeof groupsSummarySchema>;

export const groupPageSchema = z.object({
  items: z.array(groupRowSchema),
  total: count,
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  /** Per status, with the search, exam and visibility applied (for the tabs). */
  counts: z.object({ all: count, active: count, suspended: count, deleted: count }),
});
export type GroupPage = z.infer<typeof groupPageSchema>;

export const groupMemberSchema = groupPersonSchema.extend({
  role: z.enum(GROUP_ROLES),
  joinedAt: iso,
});
export type GroupMember = z.infer<typeof groupMemberSchema>;

export const groupEventSchema = z.object({
  id: z.string(),
  kind: z.enum(GROUP_EVENT_KINDS),
  /** The candidate who did it. */
  actor: groupPersonSchema.nullable(),
  /** The administrator who did it (StudiPod actions). */
  administrator: z.object({ id: z.string(), fullName: z.string() }).nullable(),
  /** The member it was about (removed, or the new owner). */
  subject: groupPersonSchema.nullable(),
  reason: z.string().nullable(),
  at: iso,
});
export type GroupEvent = z.infer<typeof groupEventSchema>;

export const groupReportSchema = z.object({
  caseId: z.string(),
  /** "RPT-1042". */
  number: z.string(),
  status: z.enum(CASE_STATUSES),
  reason: z.enum(REASON_CATEGORIES),
  severity: z.enum(SEVERITIES),
  createdAt: iso,
});
export type GroupReport = z.infer<typeof groupReportSchema>;

/** A candidate's report about the group itself (not about a message in its chat). */
export const groupFlagSchema = z.object({
  id: z.string(),
  reason: z.enum(GROUP_REPORT_REASONS),
  details: z.string().nullable(),
  status: z.enum(GROUP_REPORT_STATUSES),
  createdAt: iso,
  reporter: groupPersonSchema,
  resolvedAt: iso.nullable(),
  resolvedBy: z.object({ id: z.string(), fullName: z.string() }).nullable(),
  resolutionNote: z.string().nullable(),
});
export type GroupFlag = z.infer<typeof groupFlagSchema>;

export const groupDetailSchema = groupRowSchema.extend({
  description: z.string().nullable(),
  /** Owner first, then moderators, then members, each by when they joined. */
  members: z.array(groupMemberSchema),
  pendingInvitationsCount: count,
  updatedAt: iso,
  suspension: z.object({ at: iso, reason: z.string().nullable() }).nullable(),
  deletedAt: iso.nullable(),
  /** Newest first (at most 50). */
  history: z.array(groupEventSchema),
  /** Moderation cases about messages in the group chat, newest first. */
  reports: z.array(groupReportSchema),
  /**
   * Reports about the group itself, newest first. Open ones count in openReportCount.
   * Older responses don't send it.
   */
  groupReports: z.array(groupFlagSchema).default([]),
});
export type GroupDetail = z.infer<typeof groupDetailSchema>;

export interface GroupsApi {
  /** The open reports for the sidebar badge (also sent live as groups:summary). */
  getSummary(): Promise<GroupsSummary>;
  listGroups(query: GroupListQuery): Promise<GroupPage>;
  getGroup(id: string): Promise<GroupDetail>;
  suspend(id: string, reason: string): Promise<GroupDetail>;
  restore(id: string, reason: string): Promise<GroupDetail>;
  deleteGroup(id: string, reason: string): Promise<GroupDetail>;
  removeMember(id: string, userId: string, reason: string): Promise<GroupDetail>;
  transfer(id: string, userId: string, reason: string): Promise<GroupDetail>;
  /**
   * Needs groups.manage. The API answers with the group or with 204; either way the caller
   * reloads the group, so the body isn't read.
   */
  resolveReport(id: string, reportId: string, note: string): Promise<void>;
}
