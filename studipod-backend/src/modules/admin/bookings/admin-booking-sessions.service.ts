import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiException } from '../../../common/exceptions/api.exception';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import type { Prisma } from '../../../database/prisma/generated/client';
import { ObjectStorage } from '../../../integrations/cloudflare-r2/object-storage';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { isUuid } from '../../authentication/admin/account/uuid';
import {
  DB_KIND,
  DB_STATUS,
  DB_VISIBILITY,
  FINISHED_DB_STATUSES,
} from '../../bookings/bookings.constants';
import { BookingsStoreService, type SessionRecord } from '../../bookings/bookings-store.service';
import { adminCancelIn } from '../../bookings/session-cancellation';
import { CatalogueStore } from '../../catalogue/catalogue-store.service';
import { NotificationEvents } from '../../notifications/notification-events.service';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import {
  ADMIN_BOOKINGS_AUDIT as AUDIT,
  ADMIN_BOOKINGS_ERROR_CODES as CODES,
  ADMIN_BOOKINGS_RULES as RULES,
} from './admin-bookings.constants';
import {
  adminSession,
  adminSessionDetail,
  type AdminSession,
  type AdminSessionDetail,
  type AdminViewContext,
} from './admin-booking-views';
import { sessionFeedbackFor } from './admin-session-feedback';
import type { SessionsQueryDto } from './dto/admin-bookings.dto';

export interface AdminSessionPage {
  readonly items: readonly AdminSession[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
}

const DAY_MS = 86_400_000;

export const bookingNotFound = (what = 'session'): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: `We couldn’t find this ${what}.`,
  });

export const bookingInvalidState = (message: string): ApiException =>
  new ApiException({ status: HttpStatus.CONFLICT, code: CODES.invalidState, message });

/** Bookings › Sessions: the list, one session, and what an administrator can change. */
@Injectable()
export class AdminBookingSessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: BookingsStoreService,
    private readonly catalogue: CatalogueStore,
    private readonly storage: ObjectStorage,
    private readonly audit: AuditLogService,
    private readonly events: NotificationEvents,
  ) {}

  async context(now: Date): Promise<AdminViewContext> {
    return {
      now,
      catalogue: await this.catalogue.snapshot(),
      photoUrl: (key) => this.storage.publicUrlOrNull(key),
    };
  }

  async list(query: SessionsQueryDto, now = new Date()): Promise<AdminSessionPage> {
    await this.store.sweep(now);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? RULES.defaultPageSize;
    const where = whereFor(query, now);
    const ascending =
      query.tab === 'upcoming' || query.tab === 'requests' || query.tab === 'inProgress';
    const [rows, total, ctx] = await Promise.all([
      this.store.findMany({
        where,
        orderBy: [{ startsAt: ascending ? 'asc' : 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.studySession.count({ where }),
      this.context(now),
    ]);
    return { items: rows.map((row) => adminSession(row, ctx)), page, pageSize, total };
  }

  async detail(sessionId: string, now = new Date()): Promise<AdminSessionDetail> {
    await this.store.sweep(now);
    const session = await this.load(sessionId);
    const ctx = await this.context(now);
    return adminSessionDetail(session, ctx, await sessionFeedbackFor(this.prisma, session.id, ctx));
  }

  /** Cancels for everyone. Never late and never a strike; both sides are told by the app. */
  async cancel(
    sessionId: string,
    note: string,
    admin: AuthenticatedAdministrator,
    context: RequestContext,
    now = new Date(),
  ): Promise<AdminSessionDetail> {
    await this.store.sweep(now);
    const session = await this.load(sessionId);
    const open = session.status === 'PROPOSED' || session.status === 'CONFIRMED';
    if (!open || session.endsAt <= now) {
      throw bookingInvalidState('Only sessions that haven’t finished can be cancelled.');
    }
    await this.prisma.$transaction(async (tx) => {
      if (!(await adminCancelIn(tx, session, admin.id, note, now))) {
        throw bookingInvalidState('The session changed. Reload and try again.');
      }
    });
    await this.record(AUDIT.sessionCancelled, admin, context, { sessionId: session.id, note });
    await this.events.sessionChanged(session.id, {
      key: 'session.cancelled',
      actorId: null,
      recipients: session.participants
        .filter((seat) => seat.response !== 'DECLINED' && !seat.leftAt)
        .map((seat) => seat.userId),
      reminders: 'cancel',
    });
    return this.detail(session.id, now);
  }

  async reverseNoShow(
    sessionId: string,
    userId: string,
    note: string,
    admin: AuthenticatedAdministrator,
    context: RequestContext,
    now = new Date(),
  ): Promise<AdminSessionDetail> {
    const session = await this.load(sessionId);
    const seat = session.participants.find((item) => item.userId === userId);
    if (!seat) throw bookingNotFound('participant');
    if (!seat.noShowAt || seat.noShowReversedAt) {
      throw bookingInvalidState('There is no no-show to reverse for this person.');
    }
    await this.prisma.$transaction((tx) =>
      reverseNoShowIn(tx, session, userId, admin.id, note, now),
    );
    await this.record(AUDIT.noShowReversed, admin, context, {
      sessionId: session.id,
      userId,
      note,
    });
    return this.detail(session.id, now);
  }

  async clearLateCancellation(
    sessionId: string,
    userId: string,
    note: string,
    admin: AuthenticatedAdministrator,
    context: RequestContext,
    now = new Date(),
  ): Promise<AdminSessionDetail> {
    const session = await this.load(sessionId);
    const seat = session.participants.find((item) => item.userId === userId);
    if (!seat) throw bookingNotFound('participant');
    if (!seat.lateCancellationAt || seat.lateClearedAt) {
      throw bookingInvalidState('There is no late cancellation to clear for this person.');
    }
    await this.prisma.$transaction([
      this.prisma.studySessionParticipant.update({
        where: { sessionId_userId: { sessionId: session.id, userId } },
        data: { lateClearedAt: now },
      }),
      this.prisma.studySessionEvent.create({
        data: {
          sessionId: session.id,
          kind: 'LATE_CANCELLATION_CLEARED',
          actorAdminId: admin.id,
          note,
          data: { userId },
        },
      }),
    ]);
    await this.record(AUDIT.lateCancellationCleared, admin, context, {
      sessionId: session.id,
      userId,
      note,
    });
    return this.detail(session.id, now);
  }

  private async load(sessionId: string): Promise<SessionRecord> {
    if (!isUuid(sessionId)) throw bookingNotFound();
    const session = await this.store.find(sessionId);
    if (!session || session.status === 'WITHDRAWN') throw bookingNotFound();
    return session;
  }

  private record(
    action: string,
    admin: AuthenticatedAdministrator,
    context: RequestContext,
    metadata: Record<string, string>,
  ): Promise<void> {
    return this.audit.record({
      action,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata,
    });
  }
}

/**
 * Undoes a no-show: the strike goes, an open dispute about it is settled as reversed, and a
 * session that ended as a no-show counts as held.
 */
export async function reverseNoShowIn(
  tx: Prisma.TransactionClient,
  session: SessionRecord,
  userId: string,
  adminId: string,
  note: string,
  now: Date,
): Promise<void> {
  await tx.studySessionParticipant.update({
    where: { sessionId_userId: { sessionId: session.id, userId } },
    data: { noShowReversedAt: now },
  });
  if (session.status === 'NO_SHOW') {
    await tx.studySession.update({
      where: { id: session.id },
      data: { status: session.endsAt <= now ? 'COMPLETED' : 'CONFIRMED' },
    });
  }
  await tx.bookingDispute.updateMany({
    where: { sessionId: session.id, userId, status: 'OPEN' },
    data: { status: 'REVERSED', resolvedAt: now, resolvedById: adminId, resolutionNote: note },
  });
  await tx.studySessionEvent.create({
    data: {
      sessionId: session.id,
      kind: 'NO_SHOW_REVERSED',
      actorAdminId: adminId,
      note,
      data: { userId },
    },
  });
}

function dayStart(text: string): Date {
  return new Date(`${text}T00:00:00.000Z`);
}

function whereFor(query: SessionsQueryDto, now: Date): Prisma.StudySessionWhereInput {
  const and: Prisma.StudySessionWhereInput[] = [{ status: { not: 'WITHDRAWN' } }];
  switch (query.tab) {
    case 'upcoming':
      and.push({ status: 'CONFIRMED', startsAt: { gt: now } });
      break;
    case 'requests':
      and.push({ status: 'PROPOSED' });
      break;
    case 'inProgress':
      and.push({ status: 'CONFIRMED', startsAt: { lte: now }, endsAt: { gt: now } });
      break;
    case 'history':
      and.push({ status: { in: [...FINISHED_DB_STATUSES] } });
      break;
    default:
      break;
  }
  if (query.status) and.push({ status: DB_STATUS[query.status] });
  if (query.visibility) and.push({ visibility: DB_VISIBILITY[query.visibility] });
  if (query.kind) and.push({ kind: DB_KIND[query.kind] });
  if (query.examId) and.push({ examId: query.examId });
  if (query.subject) and.push({ subject: { equals: query.subject, mode: 'insensitive' } });
  if (query.minutes) and.push({ minutes: query.minutes });
  if (query.from) and.push({ startsAt: { gte: dayStart(query.from) } });
  if (query.to) and.push({ startsAt: { lt: new Date(dayStart(query.to).getTime() + DAY_MS) } });
  if (query.q) {
    const words = query.q.split(/\s+/).filter(Boolean);
    and.push({
      participants: {
        some: {
          user: {
            AND: words.map((word) => ({
              OR: [
                { firstName: { contains: word, mode: 'insensitive' as const } },
                { lastName: { contains: word, mode: 'insensitive' as const } },
                { email: { contains: word, mode: 'insensitive' as const } },
              ],
            })),
          },
        },
      },
    });
  }
  return { AND: and };
}
