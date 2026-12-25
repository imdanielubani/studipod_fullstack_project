import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { ObjectStorage } from '../../../integrations/cloudflare-r2/object-storage';
import {
  DeactivationRequestStatus,
  Prisma,
  UserStatus,
} from '../../../database/prisma/generated/client';
import type { CatalogueSnapshot } from '../../catalogue/catalogue-snapshot';
import { CatalogueStore } from '../../catalogue/catalogue-store.service';
import { countryName } from '../../catalogue/countries';
import { UNRESOLVED_STATUSES, ticketReference } from '../../support/support-tickets';
import { PLAN_FROM_API, PLAN_TO_API } from '../../users/account-plan';
import {
  DEACTIVATION_REASON_LABELS,
  DEACTIVATION_RULES,
  daysLeft,
  isDeactivationReason,
} from '../../users/account-deactivation';
import {
  fullName,
  initialsOf,
  listStatus,
  maskEmail,
  referenceDigits,
  userReference,
} from './admin-users-present';
import {
  ADMIN_USERS_RULES as RULES,
  BLOCK_REASON_LABELS,
  BLOCK_REASONS,
  type Plan,
  type UserListStatus,
} from './admin-users.constants';
import type { ListUsersQueryDto } from './dto/admin-users.dto';

export interface UserRowView {
  readonly id: string;
  readonly reference: string;
  readonly name: string;
  readonly initials: string;
  readonly photoUrl: string | null;
  readonly maskedEmail: string;
  readonly profession: string | null;
  readonly educationLevel: string | null;
  readonly country: { readonly code: string; readonly name: string } | null;
  readonly plan: Plan;
  readonly status: UserListStatus;
  readonly lastActiveAt: string | null;
  readonly isOnline: boolean;
}

export interface UserListView {
  readonly items: readonly UserRowView[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly counts: {
    readonly all: number;
    readonly suspended: number;
    readonly blocked: number;
    readonly deactivation: number;
  };
  readonly stats: {
    readonly activeThisMonth: number;
    readonly pendingVerification: number;
    readonly suspended: number;
  };
}

export interface FilterOptionView {
  readonly value: string;
  readonly label: string;
}

export interface UserFiltersView {
  readonly countries: readonly FilterOptionView[];
  readonly exams: readonly FilterOptionView[];
  readonly professions: readonly FilterOptionView[];
  readonly educationLevels: readonly FilterOptionView[];
  readonly blockReasons: readonly FilterOptionView[];
}

export interface DeactivationRowView {
  readonly userId: string;
  readonly reference: string;
  readonly name: string;
  readonly firstName: string;
  readonly initials: string;
  readonly photoUrl: string | null;
  readonly maskedEmail: string;
  readonly reason: string;
  readonly details: string | null;
  readonly plan: Plan;
  readonly requestedAt: string;
  readonly answerBy: string;
  readonly daysLeft: number;
  readonly isUrgent: boolean;
  /** Tickets that must be closed first ("TCK-8851"). */
  readonly openTickets: readonly string[];
}

type Answers = {
  location?: { homeCountry?: string };
  profession?: { professionId?: string | null; educationLevelId?: string | null };
};

const startOfMonthUtc = (now: Date): Date =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

/** Closed accounts (approved deactivations) are gone from the list and its counts. */
const LISTED: Prisma.UserWhereInput = { status: { not: UserStatus.DEACTIVATED } };
const PENDING_REQUEST: Prisma.UserWhereInput = {
  deactivationRequest: { is: { status: DeactivationRequestStatus.PENDING } },
};

const STATUS_FILTERS: Record<UserListStatus, Prisma.UserWhereInput> = {
  active: { status: UserStatus.ACTIVE, emailVerifiedAt: { not: null }, NOT: PENDING_REQUEST },
  pending: { status: UserStatus.ACTIVE, emailVerifiedAt: null, NOT: PENDING_REQUEST },
  suspended: { status: UserStatus.SUSPENDED },
  blocked: { status: UserStatus.BLOCKED },
  'deactivation-requested': { status: UserStatus.ACTIVE, ...PENDING_REQUEST },
  deactivated: { status: UserStatus.DEACTIVATED },
};

const answerIs = (path: string[], value: string): Prisma.UserWhereInput => ({
  onboarding: { is: { answers: { path, equals: value } } },
});

/** Users › All users: the list, its filters and the Account deactivation tab. */
@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogue: CatalogueStore,
    private readonly storage: ObjectStorage,
  ) {}

  async list(query: ListUsersQueryDto, now: Date = new Date()): Promise<UserListView> {
    const where = await this.listWhere(query);
    const page = query.page ?? 1;
    const [total, rows, counts, stats, catalogue] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * RULES.pageSize,
        take: RULES.pageSize,
        include: {
          onboarding: { select: { answers: true } },
          deactivationRequest: { select: { status: true } },
          sessions: {
            where: { revokedAt: null },
            orderBy: { lastUsedAt: 'desc' },
            take: 1,
            select: { lastUsedAt: true },
          },
        },
      }),
      this.counts(),
      this.stats(now),
      this.catalogue.snapshot(),
    ]);
    const onlineSince = now.getTime() - RULES.onlineWindowMs;
    const items = rows.map((user): UserRowView => {
      const answers = (user.onboarding?.answers ?? {}) as Answers;
      const lastSession = user.sessions[0]?.lastUsedAt ?? null;
      const lastActive = latest(user.lastActiveAt, lastSession);
      return {
        id: user.id,
        reference: userReference(user.id),
        name: fullName(user.firstName, user.lastName),
        initials: initialsOf(user.firstName, user.lastName),
        photoUrl: this.storage.publicUrlOrNull(user.photoKey),
        maskedEmail: maskEmail(user.email),
        ...professionOf(answers, catalogue),
        country: countryOf(answers),
        plan: PLAN_TO_API[user.plan],
        status: listStatus({
          status: user.status,
          emailVerifiedAt: user.emailVerifiedAt,
          deactivationStatus: user.deactivationRequest?.status ?? null,
        }),
        lastActiveAt: lastActive?.toISOString() ?? null,
        isOnline: lastSession !== null && lastSession.getTime() >= onlineSince,
      };
    });
    return { items, total, page, pageSize: RULES.pageSize, counts, stats };
  }

  async filters(): Promise<UserFiltersView> {
    const catalogue = await this.catalogue.snapshot();
    return {
      countries: catalogue.listCountries().map((c) => ({ value: c.code, label: c.name })),
      exams: catalogue.listDirectoryExams().map((e) => ({ value: e.id, label: e.name })),
      professions: catalogue.listProfessions().map((p) => ({ value: p.id, label: p.label })),
      educationLevels: catalogue
        .listEducationLevels()
        .map((l) => ({ value: l.id, label: l.label })),
      blockReasons: BLOCK_REASONS.map((value) => ({ value, label: BLOCK_REASON_LABELS[value] })),
    };
  }

  /** Waiting requests, the most urgent (closest answer-by date) first. */
  async deactivationRequests(now: Date = new Date()): Promise<DeactivationRowView[]> {
    const requests = await this.prisma.userDeactivationRequest.findMany({
      where: { status: DeactivationRequestStatus.PENDING, user: { status: UserStatus.ACTIVE } },
      orderBy: [{ dueAt: 'asc' }, { requestedAt: 'asc' }],
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            photoKey: true,
            plan: true,
            supportTickets: {
              where: { status: { in: [...UNRESOLVED_STATUSES] } },
              orderBy: { number: 'asc' },
              select: { number: true },
            },
          },
        },
      },
    });
    return requests.map(({ user, ...request }) => {
      const left = daysLeft(request.dueAt, now);
      return {
        userId: user.id,
        reference: userReference(user.id),
        name: fullName(user.firstName, user.lastName),
        firstName: user.firstName,
        initials: initialsOf(user.firstName, user.lastName),
        photoUrl: this.storage.publicUrlOrNull(user.photoKey),
        maskedEmail: maskEmail(user.email),
        reason: isDeactivationReason(request.reason)
          ? DEACTIVATION_REASON_LABELS[request.reason]
          : DEACTIVATION_REASON_LABELS.other,
        details: request.details,
        plan: PLAN_TO_API[user.plan],
        requestedAt: request.requestedAt.toISOString(),
        answerBy: request.dueAt.toISOString(),
        daysLeft: left,
        isUrgent: left <= DEACTIVATION_RULES.urgentFromDaysLeft,
        openTickets: user.supportTickets.map((ticket) => ticketReference(ticket.number)),
      };
    });
  }

  private async listWhere(query: ListUsersQueryDto): Promise<Prisma.UserWhereInput> {
    const and: Prisma.UserWhereInput[] = [LISTED];
    if (query.tab === 'suspended') and.push({ status: UserStatus.SUSPENDED });
    if (query.tab === 'blocked') and.push({ status: UserStatus.BLOCKED });
    if (query.status) and.push(STATUS_FILTERS[query.status]);
    if (query.plan) and.push({ plan: PLAN_FROM_API[query.plan] });
    if (query.country) and.push(answerIs(['location', 'homeCountry'], query.country));
    if (query.profession) and.push(answerIs(['profession', 'professionId'], query.profession));
    if (query.educationLevel) {
      and.push(answerIs(['profession', 'educationLevelId'], query.educationLevel));
    }
    if (query.exam) {
      and.push({
        onboarding: {
          is: { answers: { path: ['exam', 'exams'], array_contains: [{ examId: query.exam }] } },
        },
      });
    }
    const search = query.search?.trim();
    if (search) and.push(await this.searchWhere(search));
    return { AND: and };
  }

  /** A user ID or an email must match exactly; anything else matches names. */
  private async searchWhere(search: string): Promise<Prisma.UserWhereInput> {
    const digits = referenceDigits(search);
    if (digits) {
      const rows = await this.prisma.$queryRaw<{ id: string }[]>`
        SELECT id::text AS id FROM users WHERE replace(id::text, '-', '') LIKE ${`%${digits}`}`;
      return { id: { in: rows.map((row) => row.id) } };
    }
    if (search.includes('@')) return { email: search };
    const words = search.split(/\s+/).filter(Boolean);
    return {
      AND: words.map((word) => ({
        OR: [
          { firstName: { contains: word, mode: 'insensitive' as const } },
          { lastName: { contains: word, mode: 'insensitive' as const } },
        ],
      })),
    };
  }

  private async counts(): Promise<UserListView['counts']> {
    const [all, suspended, blocked, deactivation] = await Promise.all([
      this.prisma.user.count({ where: LISTED }),
      this.prisma.user.count({ where: { status: UserStatus.SUSPENDED } }),
      this.prisma.user.count({ where: { status: UserStatus.BLOCKED } }),
      this.prisma.user.count({ where: STATUS_FILTERS['deactivation-requested'] }),
    ]);
    return { all, suspended, blocked, deactivation };
  }

  private async stats(now: Date): Promise<UserListView['stats']> {
    const [activeThisMonth, pendingVerification, suspended] = await Promise.all([
      // As on the dashboard: a session used this calendar month (UTC).
      this.prisma.user.count({
        where: {
          ...LISTED,
          sessions: { some: { lastUsedAt: { gte: startOfMonthUtc(now) } } },
        },
      }),
      this.prisma.user.count({ where: { status: UserStatus.ACTIVE, emailVerifiedAt: null } }),
      this.prisma.user.count({ where: { status: UserStatus.SUSPENDED } }),
    ]);
    return { activeThisMonth, pendingVerification, suspended };
  }
}

function latest(a: Date | null, b: Date | null): Date | null {
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
}

export function professionOf(
  answers: Answers,
  catalogue: CatalogueSnapshot,
): { profession: string | null; educationLevel: string | null } {
  const professionId = answers.profession?.professionId;
  const levelId = answers.profession?.educationLevelId;
  return {
    profession: professionId ? (catalogue.profession(professionId)?.label ?? null) : null,
    educationLevel: levelId ? (catalogue.educationLevel(levelId)?.label ?? null) : null,
  };
}

export function countryOf(answers: Answers): { code: string; name: string } | null {
  const code = answers.location?.homeCountry;
  return code ? { code, name: countryName(code) } : null;
}
