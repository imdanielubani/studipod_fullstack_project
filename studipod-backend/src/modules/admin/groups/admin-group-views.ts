import type { CatalogueSnapshot } from '../../catalogue/catalogue-snapshot';
import {
  type GroupMemberRole,
  type ModerationCaseStatus,
  type ModerationSeverity,
  type StudyGroupEventKind,
  type StudyGroupStatus,
  type StudyGroupVisibility,
  type UserReportReason,
} from '../../../database/prisma/generated/client';
import {
  EVENT_TO_API,
  groupInitials,
  ROLE_TO_API,
  STATUS_TO_API,
  VISIBILITY_TO_API,
} from '../../groups/group-rules';
import type {
  GroupEventKind,
  GroupRole,
  GroupStatus,
  GroupVisibility,
} from '../../groups/groups.constants';
import { caseNumber, REASON_TO_DB, type ReportReason } from '../../moderation/moderation.constants';
import { initialsOf, userReference } from '../users/admin-users-present';

// How study groups appear in admin Group Management. No database access; never message text.

export interface AdminGroupPerson {
  readonly id: string;
  readonly fullName: string;
  readonly initials: string;
  /** "usr_2f81c0aa". */
  readonly reference: string;
}

export interface AdminGroupRow {
  readonly id: string;
  readonly name: string;
  readonly initials: string;
  readonly exam: { readonly id: string; readonly name: string } | null;
  readonly visibility: GroupVisibility;
  readonly status: GroupStatus;
  readonly owner: AdminGroupPerson | null;
  readonly memberCount: number;
  readonly memberLimit: number;
  /** Moderation cases still open about messages in the group chat. */
  readonly openReportCount: number;
  readonly createdAt: string;
}

export interface AdminGroupPage {
  readonly items: readonly AdminGroupRow[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly counts: Readonly<Record<'all' | GroupStatus, number>>;
}

export interface AdminGroupMember extends AdminGroupPerson {
  readonly role: GroupRole;
  readonly joinedAt: string;
}

export interface AdminGroupEvent {
  readonly id: string;
  readonly kind: GroupEventKind;
  /** The candidate who did it, or null when StudiPod did. */
  readonly actor: AdminGroupPerson | null;
  /** The administrator who did it (StudiPod actions). */
  readonly administrator: { readonly id: string; readonly fullName: string } | null;
  /** The member it was about (removed, or the new owner). */
  readonly subject: AdminGroupPerson | null;
  readonly reason: string | null;
  readonly at: string;
}

export interface AdminGroupReport {
  readonly caseId: string;
  /** "RPT-1042". */
  readonly number: string;
  readonly status: string;
  readonly reason: ReportReason;
  readonly severity: string;
  readonly createdAt: string;
}

export interface AdminGroupDetail extends AdminGroupRow {
  readonly description: string | null;
  readonly members: readonly AdminGroupMember[];
  readonly pendingInvitationsCount: number;
  readonly updatedAt: string;
  readonly suspension: { readonly at: string; readonly reason: string | null } | null;
  readonly deletedAt: string | null;
  readonly history: readonly AdminGroupEvent[];
  readonly reports: readonly AdminGroupReport[];
}

export interface PersonRow {
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
}

export function adminPerson(person: PersonRow): AdminGroupPerson {
  return {
    id: person.id,
    fullName: `${person.firstName.trim()} ${person.lastName.trim()}`.trim(),
    initials: initialsOf(person.firstName, person.lastName),
    reference: userReference(person.id),
  };
}

export interface GroupRowSource {
  readonly id: string;
  readonly name: string;
  readonly examId: string | null;
  readonly visibility: StudyGroupVisibility;
  readonly status: StudyGroupStatus;
  readonly memberLimit: number;
  readonly createdAt: Date;
  readonly members: readonly { readonly user: PersonRow }[];
  readonly _count: { readonly members: number };
}

export function groupRow(
  row: GroupRowSource,
  catalogue: CatalogueSnapshot,
  openReportCount: number,
): AdminGroupRow {
  const exam = row.examId ? catalogue.exam(row.examId) : null;
  const owner = row.members[0]?.user;
  return {
    id: row.id,
    name: row.name,
    initials: groupInitials(row.name),
    exam: exam ? { id: exam.id, name: exam.name } : null,
    visibility: VISIBILITY_TO_API[row.visibility],
    status: STATUS_TO_API[row.status],
    owner: owner ? adminPerson(owner) : null,
    memberCount: row._count.members,
    memberLimit: row.memberLimit,
    openReportCount,
    createdAt: row.createdAt.toISOString(),
  };
}

const ROLE_ORDER: Record<GroupRole, number> = { owner: 0, moderator: 1, member: 2 };

export function adminMembers(
  rows: readonly { role: GroupMemberRole; joinedAt: Date; user: PersonRow }[],
): AdminGroupMember[] {
  return rows
    .map((row) => ({
      ...adminPerson(row.user),
      role: ROLE_TO_API[row.role],
      joinedAt: row.joinedAt.toISOString(),
    }))
    .sort(
      (a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.joinedAt.localeCompare(b.joinedAt),
    );
}

export function adminEvent(row: {
  id: string;
  kind: StudyGroupEventKind;
  reason: string | null;
  createdAt: Date;
  actor: PersonRow | null;
  subject: PersonRow | null;
  administrator: {
    id: string;
    firstName: string;
    lastName: string;
    displayName: string | null;
  } | null;
}): AdminGroupEvent {
  return {
    id: row.id,
    kind: EVENT_TO_API[row.kind],
    actor: row.actor ? adminPerson(row.actor) : null,
    administrator: row.administrator
      ? {
          id: row.administrator.id,
          fullName:
            row.administrator.displayName ??
            `${row.administrator.firstName} ${row.administrator.lastName}`.trim(),
        }
      : null,
    subject: row.subject ? adminPerson(row.subject) : null,
    reason: row.reason,
    at: row.createdAt.toISOString(),
  };
}

const REASON_FROM_DB = Object.fromEntries(
  Object.entries(REASON_TO_DB).map(([api, db]) => [db, api]),
) as Record<UserReportReason, ReportReason>;

/** "UNDER_REVIEW" → "underReview". */
const camel = (value: string): string =>
  value.toLowerCase().replace(/_([a-z])/g, (_m, letter: string) => letter.toUpperCase());

export function adminReport(row: {
  id: string;
  number: number;
  status: ModerationCaseStatus;
  reason: UserReportReason;
  severity: ModerationSeverity;
  createdAt: Date;
}): AdminGroupReport {
  return {
    caseId: row.id,
    number: caseNumber(row.number),
    status: camel(row.status),
    reason: REASON_FROM_DB[row.reason],
    severity: row.severity.toLowerCase(),
    createdAt: row.createdAt.toISOString(),
  };
}
