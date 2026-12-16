import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { CatalogueStore } from '../../modules/catalogue/catalogue-store.service';
import {
  DB_KIND,
  DB_VISIBILITY,
  FINISHED_DB_STATUSES,
  SESSION_RULES,
  type PublicBookingSettings,
} from '../../modules/bookings/bookings.constants';
import { lengthAllowed, publicBookingSettings } from '../../modules/bookings/booking-settings';
import { BookingSettingsService } from '../../modules/bookings/booking-settings.service';
import {
  BookingsStoreService,
  type SessionRecord,
} from '../../modules/bookings/bookings-store.service';
import {
  intersect,
  slotsWithin,
  subtract,
  windowsInUtc,
  type DatedWindow,
  type Interval,
} from '../../modules/bookings/free-times';
import {
  endOf,
  proposalExpiry,
  weeklyUsage,
  weeklyWindowStart,
  type WeeklyUsage,
} from '../../modules/bookings/session-rules';
import {
  MatchingPoolService,
  type CandidateAnswers,
} from '../../modules/matching/matching-pool.service';
import { NotificationEvents } from '../../modules/notifications/notification-events.service';
import { SLOT_WINDOWS } from '../onboarding/onboarding.constants';
import type { CreateSessionDto, FreeTimesQueryDto } from './dto/sessions.dto';
import {
  invalidField,
  notAllowed,
  restricted,
  sessionNotFound,
  weeklyLimit,
} from './sessions.errors';
import { sessionView, type SessionView, type SessionViewContext } from './session-views';

export interface SessionsListView {
  readonly upcoming: readonly SessionView[];
  readonly incoming: readonly SessionView[];
  readonly sent: readonly SessionView[];
  readonly history: readonly SessionView[];
  readonly settings: PublicBookingSettings;
  readonly weekly: WeeklyUsage;
}

export interface FreeTimesView {
  readonly slots: readonly { readonly startsAt: string; readonly endsAt: string }[];
}

const DAY_MS = 86_400_000;

/** Webapp Sessions: the lists, one session, New session and Practise now, and free times. */
@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: BookingsStoreService,
    private readonly settings: BookingSettingsService,
    private readonly catalogue: CatalogueStore,
    private readonly pool: MatchingPoolService,
    private readonly storage: ObjectStorage,
    private readonly events: NotificationEvents,
  ) {}

  async list(userId: string, now = new Date()): Promise<SessionsListView> {
    await this.store.sweep(now);
    const mine = { participants: { some: { userId } } };
    const [open, finished, settings, proposedAt] = await Promise.all([
      this.store.findMany({
        where: { ...mine, status: { in: ['PROPOSED', 'CONFIRMED'] } },
        orderBy: { startsAt: 'asc' },
      }),
      this.store.findMany({
        where: { ...mine, status: { in: [...FINISHED_DB_STATUSES] } },
        orderBy: { startsAt: 'desc' },
        take: SESSION_RULES.historyLimit,
      }),
      this.settings.current(),
      this.proposedSince(userId, now),
    ]);
    const ctx = await this.context(userId, [...open, ...finished], now);
    const view = (session: SessionRecord) => sessionView(session, ctx);
    const seatOf = (session: SessionRecord) =>
      session.participants.find((seat) => seat.userId === userId);
    const incoming = open.filter((session) => waitsForMe(session, userId));
    const upcoming = open.filter((session) => {
      const seat = seatOf(session);
      return session.status === 'CONFIRMED' && seat?.response === 'ACCEPTED' && !seat.leftAt;
    });
    const sent = open.filter(
      (session) =>
        session.status === 'PROPOSED' &&
        !waitsForMe(session, userId) &&
        (session.organiserId === userId || session.pendingProposedById === userId),
    );
    return {
      upcoming: upcoming.map(view),
      incoming: incoming.map(view),
      sent: sent.map(view),
      history: finished.map(view),
      settings: publicBookingSettings(settings),
      weekly: weeklyUsage(proposedAt, settings.weeklyBookingLimit, now),
    };
  }

  async get(userId: string, sessionId: string, now = new Date()): Promise<SessionView> {
    await this.store.sweep(now);
    return this.viewOne(userId, sessionId, now);
  }

  /** One session as this candidate sees it; 404 unless they take part. */
  async viewOne(userId: string, sessionId: string, now = new Date()): Promise<SessionView> {
    const session = await this.store.find(sessionId);
    if (
      !session ||
      session.status === 'WITHDRAWN' ||
      !session.participants.some((seat) => seat.userId === userId)
    ) {
      throw sessionNotFound();
    }
    return sessionView(session, await this.context(userId, [session], now));
  }

  async create(userId: string, body: CreateSessionDto, now = new Date()): Promise<SessionView> {
    const settings = await this.settings.current();
    const answers = await this.answersOf(userId);
    if (!(answers.exam?.exams ?? []).some((exam) => exam.examId === body.examId)) {
      throw invalidField('examId', 'not_yours', 'Choose one of your exams.');
    }
    const restriction = await this.store.activeRestriction(userId, now);
    if (restriction) throw restricted(restriction.until);
    if (!settings.visibility[body.visibility]) {
      throw invalidField('visibility', 'disabled', 'This kind of session isn’t available.');
    }
    if (!lengthAllowed(settings, body.minutes)) {
      throw invalidField('minutes', 'not_offered', 'Choose one of the session lengths offered.');
    }
    const invitees = [...new Set(body.inviteeIds)];
    if (invitees.length !== body.inviteeIds.length || invitees.includes(userId)) {
      throw invalidField('inviteeIds', 'invalid', 'Invite each partner once.');
    }
    if (body.kind === 'instant' && invitees.length !== 1) {
      throw invalidField('inviteeIds', 'one_for_instant', 'Practise now invites one partner.');
    }
    if (invitees.length + 1 > settings.maxPeople[body.visibility]) {
      throw invalidField(
        'inviteeIds',
        'too_many',
        `This session holds up to ${settings.maxPeople[body.visibility]} people.`,
      );
    }
    const startsAt = this.startOf(body, now);
    await this.checkPartners(userId, invitees);
    const usage = weeklyUsage(
      await this.proposedSince(userId, now),
      settings.weeklyBookingLimit,
      now,
    );
    if (usage.used >= usage.limit) throw weeklyLimit(usage);
    const created = await this.prisma.studySession.create({
      data: {
        organiserId: userId,
        title: body.title,
        subject: body.subject,
        examId: body.examId,
        kind: DB_KIND[body.kind],
        visibility: DB_VISIBILITY[body.visibility],
        status: 'PROPOSED',
        startsAt,
        endsAt: endOf(startsAt, body.minutes),
        minutes: body.minutes,
        expiresAt: proposalExpiry(body.kind, startsAt, settings, now),
        message: body.message ?? null,
        participants: {
          create: [
            { userId, role: 'ORGANISER', response: 'ACCEPTED', respondedAt: now },
            ...invitees.map((id) => ({ userId: id, role: 'INVITEE' as const })),
          ],
        },
        events: { create: { kind: 'PROPOSED', actorUserId: userId } },
      },
    });
    await this.events.sessionChanged(created.id, {
      key: 'session.requested',
      actorId: userId,
      recipients: invitees,
    });
    return this.viewOne(userId, created.id, now);
  }

  async freeTimes(
    userId: string,
    query: FreeTimesQueryDto,
    now = new Date(),
  ): Promise<FreeTimesView> {
    const others = [...new Set(query.with)].filter((id) => id !== userId);
    if (others.length === 0) throw invalidField('with', 'invalid', 'Choose at least one partner.');
    await this.checkPartners(userId, others, false);
    const minutes = query.minutes ?? 60;
    const from = Math.max(now.getTime(), query.from ? new Date(query.from).getTime() : 0);
    const to = from + (query.days ?? SESSION_RULES.freeTimesDefaultDays) * DAY_MS;
    const people = [userId, ...others];
    const members = new Map((await this.pool.members(people)).map((m) => [m.user.id, m.answers]));
    let free: Interval[] = [{ start: from, end: to }];
    for (const id of people) {
      const answers = members.get(id);
      const timeZone = answers?.location?.timezone;
      const days = examDayWindows(answers);
      if (!timeZone || days.length === 0) return { slots: [] };
      free = intersect(free, windowsInUtc(days, timeZone));
    }
    const busy = await this.prisma.studySession.findMany({
      where: {
        status: 'CONFIRMED',
        startsAt: { lt: new Date(to) },
        endsAt: { gt: new Date(from) },
        participants: { some: { userId: { in: people }, response: 'ACCEPTED', leftAt: null } },
      },
      select: { startsAt: true, endsAt: true },
    });
    const open = subtract(
      free,
      busy.map((session) => ({ start: session.startsAt.getTime(), end: session.endsAt.getTime() })),
    );
    const slots = slotsWithin(
      open,
      minutes,
      from,
      SESSION_RULES.freeTimesStepMinutes,
      SESSION_RULES.freeTimesMaxSlots,
    );
    return {
      slots: slots.map((slot) => ({
        startsAt: new Date(slot.start).toISOString(),
        endsAt: new Date(slot.end).toISOString(),
      })),
    };
  }

  /** The view context for these sessions: catalogue, rules, answers and partners. */
  async context(
    viewerId: string,
    sessions: readonly SessionRecord[],
    now: Date,
  ): Promise<SessionViewContext> {
    const ids = [
      ...new Set(sessions.flatMap((session) => session.participants.map((seat) => seat.userId))),
    ];
    const [catalogue, settings, members, partnerships, feedback] = await Promise.all([
      this.catalogue.snapshot(),
      this.settings.current(),
      this.pool.members(ids),
      this.prisma.partnership.findMany({
        where: { endedAt: null, OR: [{ userAId: viewerId }, { userBId: viewerId }] },
        select: { userAId: true, userBId: true },
      }),
      this.prisma.sessionFeedback.findMany({
        where: { userId: viewerId, sessionId: { in: sessions.map((session) => session.id) } },
        select: { sessionId: true, rating: true, createdAt: true },
      }),
    ]);
    return {
      viewerId,
      now,
      settings,
      catalogue,
      answers: new Map(members.map((member) => [member.user.id, member.answers])),
      partnerIds: new Set(
        partnerships.map((p) => (p.userAId === viewerId ? p.userBId : p.userAId)),
      ),
      feedback: new Map(feedback.map((row) => [row.sessionId, row])),
      photoUrl: (key) => this.storage.publicUrlOrNull(key),
    };
  }

  private startOf(body: CreateSessionDto, now: Date): Date {
    if (body.kind === 'instant') return now;
    if (!body.startsAt) throw invalidField('startsAt', 'required', 'Choose a start time.');
    const startsAt = new Date(body.startsAt);
    if (startsAt <= now) throw invalidField('startsAt', 'past', 'Choose a time in the future.');
    return startsAt;
  }

  /** Every person must be an active partner, and neither side may have blocked the other. */
  private async checkPartners(userId: string, others: readonly string[], forInvite = true) {
    for (const otherId of others) {
      const [partnership, blocked] = await Promise.all([
        this.pool.activePartnership(userId, otherId),
        this.pool.blockedEitherWay(userId, otherId),
      ]);
      if (!partnership || blocked) {
        throw notAllowed(
          forInvite ? 'You can only invite your partners.' : 'Choose one of your partners.',
        );
      }
    }
  }

  private async answersOf(userId: string): Promise<CandidateAnswers> {
    const [member] = await this.pool.members([userId]);
    return member?.answers ?? {};
  }

  private async proposedSince(userId: string, now: Date): Promise<Date[]> {
    const rows = await this.prisma.studySession.findMany({
      where: { organiserId: userId, createdAt: { gt: weeklyWindowStart(now) } },
      select: { createdAt: true },
    });
    return rows.map((row) => row.createdAt);
  }
}

type SavedDay = { date: string; slot: keyof typeof SLOT_WINDOWS; start?: string; end?: string };

/** The exam days a candidate chose, with their hours (the slot's standard hours if missing). */
function examDayWindows(answers: CandidateAnswers | undefined): DatedWindow[] {
  const days = (answers?.['exam-days']?.days ?? []) as readonly SavedDay[];
  return days.flatMap((day) => {
    const standard = SLOT_WINDOWS[day.slot];
    if (!standard) return [];
    return [{ date: day.date, start: day.start ?? standard.start, end: day.end ?? standard.end }];
  });
}

/**
 * Whether the session waits for this candidate: someone else suggested a new time, or they
 * haven't answered the invitation (and aren't the one who suggested a new time).
 */
export function waitsForMe(session: SessionRecord, userId: string): boolean {
  if (session.status !== 'PROPOSED' && session.status !== 'CONFIRMED') return false;
  const seat = session.participants.find((item) => item.userId === userId);
  if (!seat || seat.leftAt || seat.response === 'DECLINED') return false;
  if (session.pendingProposedById) return session.pendingProposedById !== userId;
  return seat.response === 'PENDING';
}
