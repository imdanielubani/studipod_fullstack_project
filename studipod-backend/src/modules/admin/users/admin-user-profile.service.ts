import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { ObjectStorage } from '../../../integrations/cloudflare-r2/object-storage';
import { maskPhone } from '../../../common/utils/client-device';
import {
  DataExportStatus,
  IdentityProvider,
  UserStatus,
} from '../../../database/prisma/generated/client';
import type { CatalogueSnapshot } from '../../catalogue/catalogue-snapshot';
import { CatalogueStore } from '../../catalogue/catalogue-store.service';
import { STATUS_FROM_DB, TOPIC_FROM_DB, ticketReference } from '../../support/support-tickets';
import type { SupportStatus, SupportTopic } from '../../support/support-tickets';
import { DEACTIVATION_AUDIT } from '../../users/account-deactivation';
import { PLAN_TO_API } from '../../users/account-plan';
import { isUuid } from '../../authentication/admin/account/uuid';
import {
  deviceName,
  fullName,
  initialsOf,
  listStatus,
  maskEmail,
  userReference,
} from './admin-users-present';
import {
  ADMIN_USERS_AUDIT,
  ADMIN_USERS_RULES as RULES,
  BLOCK_REASON_LABELS,
  isBlockReason,
  type Plan,
  type UserListStatus,
} from './admin-users.constants';
import { TWO_STEP_AUDIT } from '../../authentication/two-step/two-step-audit';
import { TwoStepStore } from '../../authentication/two-step/two-step.store';
import { userNotFound } from './admin-users.errors';
import { profileExtrasOf, type AboutAnswers, type PartnerLevel } from './admin-user-about';
import { countryOf, professionOf } from './admin-users.service';

type Slot = 'morning' | 'afternoon' | 'evening';

type ProfileAnswers = {
  location?: { homeCountry?: string; timezone?: string };
  profession?: { professionId?: string | null; educationLevelId?: string | null };
  exam?: {
    exams?: ReadonlyArray<{
      examId: string;
      month: string | null;
      subjects?: readonly string[];
    }>;
  };
  subjects?: { subjects?: readonly string[] };
  'study-style'?: { languages?: readonly string[] };
  'exam-days'?: { days?: ReadonlyArray<{ date: string; slot: Slot }> };
};

export type ActivityKind =
  | 'account-made'
  | 'email-confirmed'
  | 'profile-finished'
  | 'signed-in'
  | 'ticket-sent'
  | 'deactivation-requested'
  | 'deactivation-cancelled'
  | 'security'
  | 'admin-action';

export interface ActivityView {
  readonly id: string;
  readonly kind: ActivityKind;
  readonly at: string;
  readonly title: string;
  readonly detail: string | null;
}

export interface UserExamView {
  readonly examId: string;
  readonly name: string;
  readonly organisation: string | null;
  /** "2027-01", or null when they haven't picked a month. */
  readonly month: string | null;
  readonly subjects: readonly string[];
  /** ISO dates (YYYY-MM-DD) of their exam days; only the main exam has them. */
  readonly days: readonly string[];
  readonly isCurrent: boolean;
}

export interface UserTicketView {
  readonly id: string;
  readonly reference: string;
  readonly subject: string;
  readonly topic: SupportTopic;
  readonly status: SupportStatus;
  readonly createdAt: string;
}

export interface UserRestrictionView {
  readonly kind: 'suspended' | 'blocked';
  readonly at: string | null;
  readonly reason: string | null;
  readonly details: string | null;
  /** The administrator who blocked the account; null for automatic suspensions. */
  readonly by: string | null;
}

export interface UserProfileView {
  readonly id: string;
  readonly reference: string;
  readonly firstName: string;
  readonly name: string;
  readonly initials: string;
  /** Their profile photo; null when they have none. */
  readonly photoUrl: string | null;
  readonly status: UserListStatus;
  readonly joinedAt: string;
  readonly lastActiveAt: string | null;
  readonly isOnline: boolean;
  readonly plan: Plan;
  readonly about: {
    readonly country: { readonly code: string; readonly name: string } | null;
    /** IANA zone ("Africa/Lagos"); the dashboard shows "Lagos (GMT+1)". */
    readonly timezone: string | null;
    readonly languages: readonly string[];
    readonly profession: string | null;
    readonly educationLevel: string | null;
    readonly studyTimes: readonly Slot[];
    /** State or region ("London"), Settings › Location. */
    readonly region: string | null;
    /** Settings › Profile "About you" (plain text). */
    readonly aboutYou: string | null;
    readonly sessionMinutes: number | null;
    readonly partnerLevel: PartnerLevel | null;
  };
  readonly contact: {
    readonly maskedEmail: string;
    /** The mobile number from Settings › Personal information, masked; null when not added. */
    readonly maskedPhone: string | null;
    /** Present while this administrator may see the full details. */
    readonly shown: {
      readonly email: string;
      readonly phone: string | null;
      readonly until: string;
    } | null;
  };
  readonly account: {
    readonly emailConfirmedAt: string | null;
    readonly signIn: readonly ('password' | 'google' | 'apple')[];
    readonly openSessions: number;
    /** A new email waiting for its link (the address masked). */
    readonly pendingEmailChange: {
      readonly maskedEmail: string;
      readonly requestedAt: string;
      readonly expiresAt: string;
    } | null;
    /** Google and Apple accounts connected (their emails masked). */
    readonly linkedAccounts: readonly {
      readonly provider: 'google' | 'apple';
      readonly maskedEmail: string;
      readonly linkedAt: string;
      readonly lastUsedAt: string;
    }[];
    /** Download your data requests, newest first. Never the file or its link. */
    readonly dataExports: readonly {
      readonly id: string;
      readonly status: 'preparing' | 'ready' | 'failed' | 'expired';
      readonly requestedAt: string;
      readonly readyAt: string | null;
      readonly expiresAt: string | null;
    }[];
    /** Two-step verification; never the secret or the codes. */
    readonly twoStep: {
      readonly enabled: boolean;
      readonly enabledAt: string | null;
      readonly recoveryCodesLeft: number;
    };
  };
  readonly restriction: UserRestrictionView | null;
  readonly exams: readonly UserExamView[];
  readonly activity: readonly ActivityView[];
  readonly support: readonly UserTicketView[];
}

const SLOTS: readonly Slot[] = ['morning', 'afternoon', 'evening'];

const ADMIN_ACTION_TITLES: Record<string, string> = {
  [ADMIN_USERS_AUDIT.blocked]: 'Blocked by StudiPod',
  [ADMIN_USERS_AUDIT.unblocked]: 'Unblocked by StudiPod',
  [ADMIN_USERS_AUDIT.reactivated]: 'Reactivated by StudiPod',
  [ADMIN_USERS_AUDIT.deactivationDeclined]: 'Deactivation request declined',
  [ADMIN_USERS_AUDIT.deactivationApproved]: 'Account closed on request',
  [ADMIN_USERS_AUDIT.planChanged]: 'Plan changed by StudiPod',
  [ADMIN_USERS_AUDIT.signedOutEverywhere]: 'Signed out of every device by StudiPod',
  [ADMIN_USERS_AUDIT.twoStepReset]: 'Two-step verification turned off by StudiPod',
};

/** The candidate's own two-step changes, shown in Recent activity. */
const SECURITY_TITLES: Record<string, string> = {
  [TWO_STEP_AUDIT.enabled]: 'Turned on two-step verification',
  [TWO_STEP_AUDIT.disabled]: 'Turned off two-step verification',
  [TWO_STEP_AUDIT.recoveryCodesRegenerated]: 'Made new recovery codes',
  [TWO_STEP_AUDIT.recoveryCodeUsed]: 'Logged in with a recovery code',
};

const currentMonth = (now: Date): string =>
  `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;

/** Users › a candidate's profile. Private messages are never part of it. */
@Injectable()
export class AdminUserProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogue: CatalogueStore,
    private readonly twoStep: TwoStepStore,
    private readonly storage: ObjectStorage,
  ) {}

  async profile(
    id: string,
    administratorId: string,
    now: Date = new Date(),
  ): Promise<UserProfileView> {
    if (!isUuid(id)) throw userNotFound();
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        onboarding: { select: { answers: true } },
        deactivationRequest: true,
        identities: {
          select: { provider: true, email: true, createdAt: true, lastUsedAt: true },
          orderBy: { createdAt: 'asc' },
        },
        emailChange: { select: { newEmail: true, sentAt: true, expiresAt: true } },
        dataExports: {
          orderBy: { requestedAt: 'desc' },
          take: RULES.dataExportLimit,
          select: { id: true, status: true, requestedAt: true, readyAt: true, expiresAt: true },
        },
        sessions: {
          orderBy: { createdAt: 'desc' },
          take: RULES.activityLimit,
          select: {
            id: true,
            createdAt: true,
            lastUsedAt: true,
            revokedAt: true,
            userAgent: true,
            location: true,
            refreshTokens: {
              where: { replacedAt: null, expiresAt: { gt: now } },
              select: { id: true },
              take: 1,
            },
          },
        },
        supportTickets: {
          orderBy: { createdAt: 'desc' },
          take: RULES.supportLimit,
          select: {
            id: true,
            number: true,
            subject: true,
            topic: true,
            status: true,
            createdAt: true,
          },
        },
      },
    });
    if (!user) throw userNotFound();

    const [catalogue, reveal, audit, twoStep] = await Promise.all([
      this.catalogue.snapshot(),
      this.prisma.adminContactReveal.findFirst({
        where: { administratorId, userId: id, expiresAt: { gt: now } },
        orderBy: { expiresAt: 'desc' },
      }),
      this.prisma.auditLog.findMany({
        where: {
          action: {
            in: [
              ...Object.keys(ADMIN_ACTION_TITLES),
              ...Object.keys(SECURITY_TITLES),
              ...Object.values(DEACTIVATION_AUDIT),
            ],
          },
          metadata: { path: ['userId'], equals: id },
        },
        orderBy: { createdAt: 'desc' },
        take: RULES.activityLimit,
        include: { administrator: { select: { firstName: true, lastName: true } } },
      }),
      this.twoStep.status(id),
    ]);

    const answers = (user.onboarding?.answers ?? {}) as ProfileAnswers;
    const live = user.sessions.filter((s) => !s.revokedAt);
    const lastSession = live[0]
      ? live.reduce((a, b) => (a.lastUsedAt > b.lastUsedAt ? a : b))
      : null;
    const lastActive =
      user.lastActiveAt && lastSession
        ? new Date(Math.max(user.lastActiveAt.getTime(), lastSession.lastUsedAt.getTime()))
        : (user.lastActiveAt ?? lastSession?.lastUsedAt ?? null);

    const blockedEntry = audit.find((entry) => entry.action === ADMIN_USERS_AUDIT.blocked);
    const activity: ActivityView[] = [
      {
        id: `made-${user.id}`,
        kind: 'account-made' as const,
        at: user.createdAt,
        title: 'Made an account',
        detail: null,
      },
      ...(user.emailVerifiedAt
        ? [
            {
              id: `email-${user.id}`,
              kind: 'email-confirmed' as const,
              at: user.emailVerifiedAt,
              title: 'Confirmed their email',
              detail: null,
            },
          ]
        : []),
      ...(user.onboardingCompletedAt
        ? [
            {
              id: `profile-${user.id}`,
              kind: 'profile-finished' as const,
              at: user.onboardingCompletedAt,
              title: 'Finished setting up their profile',
              detail: null,
            },
          ]
        : []),
      ...user.sessions.map((session) => ({
        id: `session-${session.id}`,
        kind: 'signed-in' as const,
        at: session.createdAt,
        title: 'Signed in',
        detail:
          [deviceName(session.userAgent), session.location].filter(Boolean).join(' · ') || null,
      })),
      ...user.supportTickets.map((ticket) => ({
        id: `ticket-${ticket.id}`,
        kind: 'ticket-sent' as const,
        at: ticket.createdAt,
        title: 'Contacted support',
        detail: `${ticketReference(ticket.number)} · ${ticket.subject}`,
      })),
      ...audit.map((entry) => activityFromAudit(entry)),
    ]
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .slice(0, RULES.activityLimit)
      .map((event) => ({ ...event, at: event.at.toISOString() }));

    return {
      id: user.id,
      reference: userReference(user.id),
      firstName: user.firstName,
      name: fullName(user.firstName, user.lastName),
      initials: initialsOf(user.firstName, user.lastName),
      photoUrl: this.storage.publicUrlOrNull(user.photoKey),
      status: listStatus({
        status: user.status,
        emailVerifiedAt: user.emailVerifiedAt,
        deactivationStatus: user.deactivationRequest?.status ?? null,
      }),
      joinedAt: user.createdAt.toISOString(),
      lastActiveAt: lastActive?.toISOString() ?? null,
      isOnline:
        lastSession !== null &&
        lastSession.lastUsedAt.getTime() >= now.getTime() - RULES.onlineWindowMs,
      plan: PLAN_TO_API[user.plan],
      about: {
        country: countryOf(answers),
        timezone: answers.location?.timezone ?? null,
        languages: (answers['study-style']?.languages ?? []).map(
          (code) => catalogue.language(code)?.name ?? code,
        ),
        ...professionOf(answers, catalogue),
        studyTimes: SLOTS.filter((slot) =>
          (answers['exam-days']?.days ?? []).some((day) => day.slot === slot),
        ),
        ...profileExtrasOf(answers as AboutAnswers, catalogue),
      },
      contact: {
        maskedEmail: maskEmail(user.email),
        maskedPhone: maskPhone(user.mobileNumber),
        shown: reveal
          ? { email: user.email, phone: user.mobileNumber, until: reveal.expiresAt.toISOString() }
          : null,
      },
      account: {
        emailConfirmedAt: user.emailVerifiedAt?.toISOString() ?? null,
        signIn: [
          ...(user.passwordHash ? (['password'] as const) : []),
          ...(user.identities.some((i) => i.provider === IdentityProvider.GOOGLE)
            ? (['google'] as const)
            : []),
          ...(user.identities.some((i) => i.provider === IdentityProvider.APPLE)
            ? (['apple'] as const)
            : []),
        ],
        openSessions: live.filter((s) => s.refreshTokens.length > 0).length,
        pendingEmailChange: user.emailChange
          ? {
              maskedEmail: maskEmail(user.emailChange.newEmail),
              requestedAt: user.emailChange.sentAt.toISOString(),
              expiresAt: user.emailChange.expiresAt.toISOString(),
            }
          : null,
        linkedAccounts: user.identities.map((identity) => ({
          provider: identity.provider === IdentityProvider.GOOGLE ? 'google' : 'apple',
          maskedEmail: maskEmail(identity.email),
          linkedAt: identity.createdAt.toISOString(),
          lastUsedAt: identity.lastUsedAt.toISOString(),
        })),
        dataExports: user.dataExports.map((request) => ({
          id: request.id,
          status: exportStatusOf(request, now),
          requestedAt: request.requestedAt.toISOString(),
          readyAt: request.readyAt?.toISOString() ?? null,
          expiresAt: request.expiresAt?.toISOString() ?? null,
        })),
        twoStep: {
          enabled: twoStep.enabled,
          enabledAt: twoStep.enabledAt?.toISOString() ?? null,
          recoveryCodesLeft: twoStep.recoveryCodesLeft,
        },
      },
      restriction: restrictionOf(user, blockedEntry),
      exams: examsOf(answers, catalogue, now),
      activity,
      support: user.supportTickets.map((ticket) => ({
        id: ticket.id,
        reference: ticketReference(ticket.number),
        subject: ticket.subject,
        topic: TOPIC_FROM_DB[ticket.topic],
        status: STATUS_FROM_DB[ticket.status],
        createdAt: ticket.createdAt.toISOString(),
      })),
    };
  }
}

/** A ready file whose 7 days are up reads as expired before the hourly sweep deletes it. */
function exportStatusOf(
  request: { status: DataExportStatus; expiresAt: Date | null },
  now: Date,
): 'preparing' | 'ready' | 'failed' | 'expired' {
  switch (request.status) {
    case DataExportStatus.PENDING:
      return 'preparing';
    case DataExportStatus.READY:
      return request.expiresAt && request.expiresAt <= now ? 'expired' : 'ready';
    case DataExportStatus.FAILED:
      return 'failed';
    case DataExportStatus.EXPIRED:
      return 'expired';
  }
}

type AuditEntry = {
  id: string;
  action: string;
  createdAt: Date;
  metadata: unknown;
  administrator: { firstName: string; lastName: string } | null;
};

function activityFromAudit(entry: AuditEntry): {
  id: string;
  kind: ActivityKind;
  at: Date;
  title: string;
  detail: string | null;
} {
  const by = entry.administrator
    ? `By ${fullName(entry.administrator.firstName, entry.administrator.lastName)}`
    : null;
  if (entry.action === DEACTIVATION_AUDIT.requested) {
    return {
      id: entry.id,
      kind: 'deactivation-requested',
      at: entry.createdAt,
      title: 'Asked to delete their account',
      detail: null,
    };
  }
  const security = SECURITY_TITLES[entry.action];
  if (security) {
    return { id: entry.id, kind: 'security', at: entry.createdAt, title: security, detail: null };
  }
  if (entry.action === DEACTIVATION_AUDIT.cancelled) {
    return {
      id: entry.id,
      kind: 'deactivation-cancelled',
      at: entry.createdAt,
      title: 'Cancelled their deactivation request',
      detail: null,
    };
  }
  return {
    id: entry.id,
    kind: 'admin-action',
    at: entry.createdAt,
    title: ADMIN_ACTION_TITLES[entry.action] ?? 'Changed by StudiPod',
    detail: by,
  };
}

function restrictionOf(
  user: {
    status: UserStatus;
    restrictedAt: Date | null;
    restrictionReason: string | null;
    restrictionDetails: string | null;
  },
  blockedEntry: AuditEntry | undefined,
): UserRestrictionView | null {
  if (user.status !== UserStatus.SUSPENDED && user.status !== UserStatus.BLOCKED) return null;
  const isBlocked = user.status === UserStatus.BLOCKED;
  const reason = user.restrictionReason;
  return {
    kind: isBlocked ? 'blocked' : 'suspended',
    at: user.restrictedAt?.toISOString() ?? null,
    reason: reason && isBlockReason(reason) ? BLOCK_REASON_LABELS[reason] : reason,
    details: user.restrictionDetails,
    by:
      isBlocked && blockedEntry?.administrator
        ? fullName(blockedEntry.administrator.firstName, blockedEntry.administrator.lastName)
        : null,
  };
}

function examsOf(answers: ProfileAnswers, catalogue: CatalogueSnapshot, now: Date): UserExamView[] {
  const thisMonth = currentMonth(now);
  const days = (answers['exam-days']?.days ?? []).map((day) => day.date).sort();
  return (answers.exam?.exams ?? []).map((choice, index) => {
    const exam = catalogue.examDetails(choice.examId);
    const isMain = index === 0;
    return {
      examId: choice.examId,
      name: exam?.name ?? choice.examId,
      organisation: exam?.organisation || null,
      month: choice.month,
      subjects: isMain ? (answers.subjects?.subjects ?? []) : (choice.subjects ?? []),
      days: isMain ? days : [],
      isCurrent: choice.month === null || choice.month >= thisMonth,
    };
  });
}
