import type { Prisma } from '../../../database/prisma/generated/client';
import type { CatalogueSnapshot } from '../../catalogue/catalogue-snapshot';
import { NO_FILES, type AdminMediaView, type ContentFiles } from './admin-feed-media.service';
import { fullName, maskEmail } from '../users/admin-users-present';
import { professionOf } from '../users/admin-users.service';
import {
  AREA_FROM_DB,
  CATEGORY_LABELS,
  DECISION_FROM_DB,
  FEED_RULES as RULES,
  decisionLabel,
  formatDuration,
  itemNumber,
  type AccessStatus,
  type CommentStatus,
  type ContentKind,
  type ContentStatus,
  type DecisionKind,
  type PhotoStatus,
} from './admin-feed.constants';

// What admin Feed returns. The people who reported something are never named or counted
// individually beyond "N people".

export const ADMIN_SELECT = { id: true, firstName: true, lastName: true } as const;
type NamedAdmin = { id: string; firstName: string; lastName: string };

export const REPORT_SELECT = {
  reason: true,
  note: true,
  createdAt: true,
  resolvedAt: true,
} as const;
const DECISION_INCLUDE = {
  orderBy: { createdAt: 'desc' },
  take: 1,
  include: { decidedBy: { select: ADMIN_SELECT } },
} as const;

export const CONTENT_INCLUDE = {
  exam: { select: { name: true } },
  moderatedBy: { select: ADMIN_SELECT },
  reports: { select: REPORT_SELECT, orderBy: { createdAt: 'asc' } },
  decisions: DECISION_INCLUDE,
  _count: { select: { photos: { where: { status: { not: 'REMOVED' } } } } },
  photos: {
    orderBy: { position: 'asc' },
    select: {
      id: true,
      kind: true,
      fileKey: true,
      contentType: true,
      posterKey: true,
      description: true,
      status: true,
    },
  },
} as const satisfies Prisma.FeedPostInclude;

export const COMMENT_INCLUDE = {
  post: {
    select: {
      id: true,
      kind: true,
      author: { select: { firstName: true, lastName: true } },
    },
  },
  moderatedBy: { select: ADMIN_SELECT },
  reports: { select: REPORT_SELECT, orderBy: { createdAt: 'asc' } },
  decisions: DECISION_INCLUDE,
} as const satisfies Prisma.FeedCommentInclude;

export const PHOTO_INCLUDE = {
  post: {
    select: {
      id: true,
      number: true,
      kind: true,
      text: true,
      authorId: true,
      audience: true,
      exam: { select: { name: true } },
      _count: { select: { photos: true } },
    },
  },
  moderatedBy: { select: ADMIN_SELECT },
  reports: { select: REPORT_SELECT, orderBy: { createdAt: 'asc' } },
  decisions: DECISION_INCLUDE,
} as const satisfies Prisma.FeedPhotoInclude;

export const PAUSE_INCLUDE = {
  createdBy: { select: ADMIN_SELECT },
  endedBy: { select: ADMIN_SELECT },
} as const satisfies Prisma.FeedPostingPauseInclude;

export const ACTIVITY_INCLUDE = {
  administrator: { select: ADMIN_SELECT },
  person: { select: { id: true, firstName: true, lastName: true } },
} as const satisfies Prisma.FeedActivityInclude;

export type ContentRecord = Prisma.FeedPostGetPayload<{ include: typeof CONTENT_INCLUDE }>;
export type CommentRecord = Prisma.FeedCommentGetPayload<{ include: typeof COMMENT_INCLUDE }>;
export type PhotoRecord = Prisma.FeedPhotoGetPayload<{ include: typeof PHOTO_INCLUDE }>;
export type PauseRecord = Prisma.FeedPostingPauseGetPayload<{ include: typeof PAUSE_INCLUDE }>;
export type ActivityRecord = Prisma.FeedActivityGetPayload<{ include: typeof ACTIVITY_INCLUDE }>;
type ReportRecord = {
  reason: string;
  note: string | null;
  createdAt: Date;
  resolvedAt: Date | null;
};
type DecisionRecord = ContentRecord['decisions'][number];

// ─── Views ─────────────────────────────────────────────────────────────────────────────────

export interface FeedPersonView {
  readonly id: string;
  readonly fullName: string;
  /** Masked, as on the Users pages. */
  readonly email: string;
  readonly avatarUrl: string | null;
  /** Their main exam, or "No exam yet". */
  readonly exam: string;
  /** "Medical doctor", or "Not given". */
  readonly profession: string;
  /** "Oct 2026". */
  readonly joined: string;
  /** Reports on their posts, reels, comments and photos, other than the one being shown. */
  readonly earlierReports: number;
  readonly posts: number;
}

export interface FeedModerationView {
  readonly by: string;
  readonly at: string;
  readonly reason: string;
}

export interface FeedReportView {
  readonly reason: string;
  readonly firstAt: string;
  readonly dueAt: string;
  readonly notes: string[];
}

export interface FeedDecisionView {
  readonly kind: DecisionKind;
  readonly label: string;
  readonly reason: string;
  readonly by: string;
  readonly at: string;
  readonly toldAuthor: boolean;
}

export interface FeedHistoryView {
  readonly at: string;
  readonly title: string;
  readonly detail: string;
}

interface Reviewable {
  readonly reports: number;
  readonly report: FeedReportView | null;
  readonly isOverdue: boolean;
  readonly moderation: FeedModerationView | null;
  readonly decision: FeedDecisionView | null;
  readonly history: FeedHistoryView[];
}

export interface ContentView extends Reviewable {
  readonly id: string;
  readonly kind: ContentKind;
  readonly number: string;
  readonly text: string;
  readonly category: string | null;
  readonly photoCount: number;
  readonly duration: string | null;
  readonly author: FeedPersonView;
  readonly sharedWith: string;
  readonly postedAt: string;
  readonly status: ContentStatus;
  readonly commentsOff: boolean;
  /** Its photos and videos, in order, removed ones marked. */
  readonly media: AdminMediaView[];
  /** Reels: the video and the part candidates see. */
  readonly video: ContentFiles['video'];
}

export interface CommentView extends Reviewable {
  readonly id: string;
  readonly number: string;
  readonly text: string;
  readonly author: FeedPersonView;
  readonly postId: string;
  readonly onOwner: string;
  readonly onKind: ContentKind;
  readonly postedAt: string;
  readonly status: CommentStatus;
}

export interface PhotoView extends Reviewable {
  readonly id: string;
  readonly number: string;
  readonly fileName: string;
  readonly postId: string;
  readonly postNumber: string;
  readonly postText: string;
  readonly position: number;
  readonly ofPhotos: number;
  readonly author: FeedPersonView;
  readonly sharedWith: string;
  readonly description: string | null;
  readonly sizeMb: number;
  readonly postedAt: string;
  readonly status: PhotoStatus;
  readonly descriptionAskedAt: string | null;
  /** A photo, or a video in a post. */
  readonly kind: 'photo' | 'video';
  /** Signed and short-lived; null when file storage isn't set up. */
  readonly url: string | null;
  readonly posterUrl: string | null;
}

export interface AccessView {
  readonly id: string;
  readonly person: FeedPersonView;
  readonly status: AccessStatus;
  readonly reason: string;
  readonly by: string;
  readonly startedAt: string;
  readonly until: string;
}

/** Where an Activity entry's item opens in admin Feed. */
export type LinkArea = 'posts' | 'reels' | 'comments' | 'photos' | 'collections' | 'stories';

export interface ActivityView {
  readonly id: string;
  readonly at: string;
  readonly admin: string;
  readonly area: LinkArea | 'access';
  readonly action: string;
  readonly target: string;
  readonly person: string;
  readonly personExam: string;
  readonly reason: string;
  readonly detail: string | null;
  readonly told: string | null;
  readonly confirmedWithCode: boolean;
  readonly link: { readonly area: LinkArea; readonly id: string } | null;
}

export interface Paged<T, C extends string> {
  readonly items: T[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  /** Items in each tab with the same search and filters. */
  readonly counts: Record<C, number>;
}

// ─── People ────────────────────────────────────────────────────────────────────────────────

export const PERSON_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  photoKey: true,
  createdAt: true,
  onboarding: { select: { answers: true } },
} as const satisfies Prisma.UserSelect;

export type PersonRecord = Prisma.UserGetPayload<{ select: typeof PERSON_SELECT }>;

interface ExamAnswers {
  exam?: { exams?: ReadonlyArray<{ examId?: unknown }> };
  profession?: { professionId?: string; educationLevelId?: string };
}

/** The exam id they put first in onboarding, if any. */
export function mainExamId(answers: unknown): string | null {
  const id = (answers as ExamAnswers | null)?.exam?.exams?.[0]?.examId;
  return typeof id === 'string' ? id : null;
}

const MONTH = new Intl.DateTimeFormat('en-GB', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function personView(
  record: PersonRecord,
  counts: { readonly posts: number; readonly reports: number },
  catalogue: CatalogueSnapshot,
  photoUrl: (key: string | null) => string | null,
): FeedPersonView {
  const answers = (record.onboarding?.answers ?? {}) as ExamAnswers;
  const examId = mainExamId(answers);
  const { profession } = professionOf(answers, catalogue);
  return {
    id: record.id,
    fullName: fullName(record.firstName, record.lastName),
    email: maskEmail(record.email),
    avatarUrl: photoUrl(record.photoKey),
    exam: examId ? (catalogue.exam(examId)?.name ?? 'No exam yet') : 'No exam yet',
    profession: profession ?? 'Not given',
    joined: MONTH.format(record.createdAt),
    earlierReports: counts.reports,
    posts: counts.posts,
  };
}

/** A person whose account was erased while something of theirs is still listed. */
export const UNKNOWN_PERSON: FeedPersonView = {
  id: '',
  fullName: 'Deleted account',
  email: '',
  avatarUrl: null,
  exam: 'No exam yet',
  profession: 'Not given',
  joined: '',
  earlierReports: 0,
  posts: 0,
};

/** The same person with this item's own reports left out of "earlier reports". */
export function withoutOwnReports(person: FeedPersonView, own: number): FeedPersonView {
  return { ...person, earlierReports: Math.max(0, person.earlierReports - own) };
}

export function adminName(admin: NamedAdmin | null): string {
  return admin ? fullName(admin.firstName, admin.lastName) : 'StudiPod';
}

// ─── Items ─────────────────────────────────────────────────────────────────────────────────

const iso = (date: Date) => date.toISOString();

function hasOpenReports(reports: readonly ReportRecord[]): boolean {
  return reports.some((report) => report.resolvedAt === null);
}

/** The most common reason, the first open report (or the first report) and every note. */
export function reportView(reports: readonly ReportRecord[]): FeedReportView | null {
  if (reports.length === 0) return null;
  const open = reports.filter((report) => report.resolvedAt === null);
  const counted = open.length > 0 ? open : reports;
  const tally = new Map<string, number>();
  for (const report of counted) tally.set(report.reason, (tally.get(report.reason) ?? 0) + 1);
  const reason = [...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
  const first = counted[0]!.createdAt;
  return {
    reason,
    firstAt: iso(first),
    dueAt: iso(new Date(first.getTime() + RULES.reportDueHours * RULES.hourMs)),
    notes: [...reports]
      .reverse()
      .map((report) => report.note?.trim() ?? '')
      .filter((note) => note.length > 0),
  };
}

function decisionView(decision: DecisionRecord | undefined, noun: string): FeedDecisionView | null {
  if (!decision) return null;
  const kind = DECISION_FROM_DB[decision.kind];
  return {
    kind,
    label: decisionLabel(kind, noun),
    reason: decision.reason,
    by: adminName(decision.decidedBy),
    at: iso(decision.createdAt),
    toldAuthor: decision.tellAuthor,
  };
}

export function moderationView(
  isTakenOff: boolean,
  record: {
    moderatedAt: Date | null;
    moderationReason: string | null;
    moderatedBy: NamedAdmin | null;
  },
): FeedModerationView | null {
  if (!isTakenOff || !record.moderatedAt) return null;
  return {
    by: adminName(record.moderatedBy),
    at: iso(record.moderatedAt),
    reason: record.moderationReason ?? '',
  };
}

function reviewable(
  reports: readonly ReportRecord[],
  status: string,
  moderation: FeedModerationView | null,
  decision: FeedDecisionView | null,
  now: Date,
): Omit<Reviewable, 'history'> {
  const report = reportView(reports);
  return {
    reports: reports.length,
    report,
    isOverdue: status === 'reported' && report !== null && new Date(report.dueAt) < now,
    moderation,
    decision,
  };
}

/** An exam name (the first, for a post shared with several), "Study partners" or "Everyone". */
export function sharedWithOf(
  audience: 'EVERYONE' | 'EXAM' | 'PARTNERS',
  exam: { name: string } | null,
): string {
  if (audience === 'PARTNERS') return 'Study partners';
  return audience === 'EXAM' && exam ? exam.name : 'Everyone';
}

export function contentStatus(record: {
  status: string;
  reports: readonly ReportRecord[];
}): ContentStatus {
  switch (record.status) {
    case 'REMOVED':
      return 'removed';
    case 'HIDDEN':
      return 'hidden';
    default:
      return hasOpenReports(record.reports) ? 'reported' : 'live';
  }
}

export function contentView(
  record: ContentRecord,
  author: FeedPersonView,
  now: Date,
  history: FeedHistoryView[] = [],
  files: ContentFiles = NO_FILES,
): ContentView {
  const kind: ContentKind = record.kind === 'REEL' ? 'reel' : 'post';
  const status = contentStatus(record);
  const moderation = moderationView(status === 'hidden' || status === 'removed', record);
  return {
    id: record.id,
    kind,
    number: itemNumber(kind === 'reel' ? 'REEL' : 'POST', record.number),
    text: record.text,
    category: record.category ? CATEGORY_LABELS[record.category] : null,
    photoCount: record._count.photos,
    duration: kind === 'reel' ? formatDuration(record.durationSeconds) : null,
    author,
    sharedWith: sharedWithOf(record.audience, record.exam),
    postedAt: iso(record.createdAt),
    status,
    commentsOff: record.commentsOff,
    media: files.media,
    video: files.video,
    ...reviewable(record.reports, status, moderation, decisionView(record.decisions[0], kind), now),
    history,
  };
}

export function commentStatus(record: {
  status: string;
  reports: readonly ReportRecord[];
}): CommentStatus {
  if (record.status === 'REMOVED') return 'removed';
  return hasOpenReports(record.reports) ? 'reported' : 'live';
}

export function commentView(
  record: CommentRecord,
  author: FeedPersonView,
  now: Date,
  history: FeedHistoryView[] = [],
): CommentView {
  const status = commentStatus(record);
  const moderation = moderationView(status === 'removed', record);
  return {
    id: record.id,
    number: itemNumber('COMMENT', record.number),
    text: record.text,
    author,
    postId: record.post.id,
    onOwner: fullName(record.post.author.firstName, record.post.author.lastName),
    onKind: record.post.kind === 'REEL' ? 'reel' : 'post',
    postedAt: iso(record.createdAt),
    status,
    ...reviewable(
      record.reports,
      status,
      moderation,
      decisionView(record.decisions[0], 'comment'),
      now,
    ),
    history,
  };
}

export function photoStatus(record: {
  status: string;
  reports: readonly ReportRecord[];
}): PhotoStatus {
  if (record.status === 'REMOVED') return 'removed';
  return hasOpenReports(record.reports) ? 'reported' : 'live';
}

const BYTES_PER_MB = 1024 * 1024;

export function photoView(
  record: PhotoRecord,
  author: FeedPersonView,
  now: Date,
  history: FeedHistoryView[] = [],
  file: Pick<AdminMediaView, 'url' | 'posterUrl'> = { url: null, posterUrl: null },
): PhotoView {
  const status = photoStatus(record);
  const moderation = moderationView(status === 'removed', record);
  return {
    id: record.id,
    number: itemNumber('PHOTO', record.number),
    fileName: record.fileName,
    postId: record.post.id,
    postNumber: itemNumber(record.post.kind === 'REEL' ? 'REEL' : 'POST', record.post.number),
    postText: record.post.text,
    position: record.position,
    ofPhotos: record.post._count.photos,
    author,
    sharedWith: sharedWithOf(record.post.audience, record.post.exam),
    description: record.description,
    sizeMb: Math.round((record.sizeBytes / BYTES_PER_MB) * 10) / 10,
    postedAt: iso(record.createdAt),
    status,
    descriptionAskedAt: record.descriptionAskedAt ? iso(record.descriptionAskedAt) : null,
    kind: record.kind === 'VIDEO' ? 'video' : 'photo',
    url: file.url,
    posterUrl: file.posterUrl,
    ...reviewable(
      record.reports,
      status,
      moderation,
      decisionView(record.decisions[0], 'photo'),
      now,
    ),
    history,
  };
}

export function accessStatus(
  pause: { until: Date; endedAt: Date | null },
  now: Date,
): AccessStatus {
  if (pause.endedAt) return 'restoredEarly';
  return pause.until > now ? 'paused' : 'ended';
}

export function accessView(record: PauseRecord, person: FeedPersonView, now: Date): AccessView {
  const status = accessStatus(record, now);
  return {
    id: record.id,
    person,
    status,
    reason: record.endedAt ? (record.endReason ?? record.reason) : record.reason,
    by: adminName(record.endedAt ? record.endedBy : record.createdBy),
    startedAt: iso(record.startsAt),
    until: iso(record.endedAt ?? record.until),
  };
}

const LINKABLE: ReadonlySet<string> = new Set<LinkArea>([
  'posts',
  'reels',
  'comments',
  'photos',
  'collections',
  'stories',
]);

export function activityView(record: ActivityRecord, personExam: string): ActivityView {
  const area = AREA_FROM_DB[record.area] as ActivityView['area'];
  return {
    id: record.id,
    at: iso(record.createdAt),
    admin: adminName(record.administrator),
    area,
    action: record.action,
    target: record.target,
    person: record.person
      ? fullName(record.person.firstName, record.person.lastName)
      : 'Deleted account',
    personExam,
    reason: record.reason,
    detail: record.detail,
    told: record.told,
    confirmedWithCode: record.confirmedWithCode,
    link:
      record.itemId && LINKABLE.has(area) ? { area: area as LinkArea, id: record.itemId } : null,
  };
}

// ─── History ───────────────────────────────────────────────────────────────────────────────

/** Shared (or made), reported, then every administrator action on the item, oldest first. */
export function historyOf(
  noun: 'Post' | 'Reel' | 'Comment' | 'Photo' | 'Collection' | 'Story',
  createdAt: Date,
  reports: readonly ReportRecord[],
  activity: ReadonlyArray<{
    createdAt: Date;
    historyWord: string | null;
    historyDetail: string | null;
    reason: string;
    administrator: NamedAdmin | null;
  }>,
): FeedHistoryView[] {
  const lines: FeedHistoryView[] = [
    noun === 'Collection'
      ? { at: iso(createdAt), title: 'Collection made', detail: 'Shown on their profile at once.' }
      : noun === 'Story'
        ? {
            at: iso(createdAt),
            title: 'Story shared',
            detail: 'Shown to their study partners at once, for 24 hours.',
          }
        : { at: iso(createdAt), title: `${noun} shared`, detail: 'Went live in the feed.' },
  ];
  const report = reportView(reports);
  if (report) {
    lines.push({
      at: iso(reports[0]!.createdAt),
      title: reports.length === 1 ? 'Reported by 1 person' : `Reported by ${reports.length} people`,
      detail: report.reason,
    });
  }
  for (const entry of activity) {
    if (!entry.historyWord) continue;
    lines.push({
      at: iso(entry.createdAt),
      title: `${entry.historyWord} by ${adminName(entry.administrator)}`,
      detail: entry.historyDetail ?? (entry.reason || 'No reason needed.'),
    });
  }
  return lines.sort((a, b) => a.at.localeCompare(b.at));
}
