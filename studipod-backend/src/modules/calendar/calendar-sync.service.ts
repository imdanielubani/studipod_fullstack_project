import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { appConfig } from '../../config/app.config';
import { PrismaService } from '../../database/prisma.service';
import type { CalendarConnection } from '../../database/prisma/generated/client';
import { CalendarProducer } from '../../queues/producers/calendar.producer';
import { timeZoneOf } from '../notifications/notification-content.service';
import {
  CalendarAccess,
  CalendarConnectionBroken,
  type ConnectionRef,
} from './calendar-access.service';
import { eventFor, planFor, type CalendarSession } from './calendar-event-content';
import { CalendarProviders } from './calendar-providers';
import { CALENDAR_RULES, FROM_DB_PROVIDER } from './calendar.constants';
import { CalendarProviderError } from './providers/calendar-provider';

const SESSION_SELECT = {
  id: true,
  title: true,
  subject: true,
  status: true,
  startsAt: true,
  endsAt: true,
  participants: {
    select: {
      userId: true,
      response: true,
      leftAt: true,
      user: { select: { firstName: true, lastName: true } },
    },
  },
} as const;

/** Sessions whose events should not be in anyone's calendar. */
const ENDED_WITHOUT_TAKING_PLACE = ['CANCELLED', 'DECLINED', 'WITHDRAWN', 'EXPIRED'] as const;
const SWEEP_LIMIT = 500;

export type SyncResult = 'written' | 'removed' | 'unchanged';

/**
 * One-way sync of sessions into connected calendars (worker only). Each job reads the session
 * as it is now and makes every connected calendar of the people in it match: confirmed and
 * booked in → the event is there and up to date; cancelled, declined, left or deleted → it is
 * removed. What was written is remembered (provider event id and a hash), so repeating a job
 * changes nothing. A provider outage throws, and BullMQ retries the job with backoff; a
 * connection that lost access is marked broken and skipped.
 */
@Injectable()
export class CalendarSyncService {
  private readonly logger = new Logger(CalendarSyncService.name);
  private readonly webappUrl: string;

  constructor(
    @Inject(appConfig.KEY) app: ConfigType<typeof appConfig>,
    private readonly prisma: PrismaService,
    private readonly providers: CalendarProviders,
    private readonly access: CalendarAccess,
    private readonly producer: CalendarProducer,
  ) {
    this.webappUrl = app.webappUrl;
  }

  /** The `sync-session` job. */
  async syncSession(sessionId: string, now: Date = new Date()): Promise<void> {
    const session = await this.prisma.studySession.findUnique({
      where: { id: sessionId },
      select: SESSION_SELECT,
    });
    const people = session?.participants.map((seat) => seat.userId) ?? [];
    const connections = await this.prisma.calendarConnection.findMany({
      where: {
        status: 'CONNECTED',
        OR: [{ userId: { in: people } }, { events: { some: { sessionId } } }],
      },
    });
    if (connections.length === 0) return;
    const zones = await this.timeZones(connections.map((item) => item.userId));
    let failure: Error | null = null;
    for (const connection of connections) {
      try {
        await this.reconcile(
          { connection },
          sessionId,
          session,
          zones.get(connection.userId) ?? null,
          now,
        );
      } catch (error: unknown) {
        if (error instanceof CalendarConnectionBroken) continue;
        this.logger.warn(`Calendar ${connection.id}, session ${sessionId}: ${String(error)}`);
        failure ??= error instanceof Error ? error : new Error(String(error));
      }
    }
    // The others are done; this one is tried again (unchanged ones are skipped then).
    if (failure) throw failure;
  }

  /** The `backfill` job: a new connection gets the person's upcoming confirmed sessions. */
  async backfill(connectionId: string, now: Date = new Date()): Promise<number> {
    const connection = await this.prisma.calendarConnection.findUnique({
      where: { id: connectionId },
    });
    if (connection?.status !== 'CONNECTED') return 0;
    const sessions = await this.prisma.studySession.findMany({
      where: {
        status: 'CONFIRMED',
        endsAt: { gt: now },
        participants: { some: { userId: connection.userId, response: 'ACCEPTED', leftAt: null } },
      },
      orderBy: { startsAt: 'asc' },
      take: CALENDAR_RULES.backfillLimit,
      select: SESSION_SELECT,
    });
    const zone = (await this.timeZones([connection.userId])).get(connection.userId) ?? null;
    const ref: ConnectionRef = { connection };
    let written = 0;
    for (const session of sessions) {
      try {
        if ((await this.reconcile(ref, session.id, session, zone, now)) === 'written') written += 1;
      } catch (error: unknown) {
        if (error instanceof CalendarConnectionBroken) return written;
        throw error;
      }
    }
    return written;
  }

  /**
   * The hourly `sweep`: sessions deleted outright (with the organiser's account) or that ended
   * without taking place but still have events, in case their sync was lost. Queues a sync for
   * each; returns how many.
   */
  async sweep(): Promise<number> {
    const rows = await this.prisma.$queryRaw<{ session_id: string }[]>`
      SELECT DISTINCT e.session_id
      FROM calendar_events e
      JOIN calendar_connections c ON c.id = e.connection_id AND c.status = 'CONNECTED'
      LEFT JOIN study_sessions s ON s.id = e.session_id
      WHERE s.id IS NULL OR s.status::text = ANY(${[...ENDED_WITHOUT_TAKING_PLACE]})
      LIMIT ${SWEEP_LIMIT}`;
    for (const row of rows) await this.producer.sessionChanged(row.session_id);
    return rows.length;
  }

  /** Makes one calendar match one session. */
  private async reconcile(
    ref: ConnectionRef,
    sessionId: string,
    session: CalendarSession | null,
    timeZone: string | null,
    now: Date,
  ): Promise<SyncResult> {
    const { connection } = ref;
    const plan = planFor(session, connection.userId);
    if (plan === 'keep') return 'unchanged';
    const client = this.providers.get(FROM_DB_PROVIDER[connection.provider]);
    const mapping = await this.prisma.calendarEvent.findUnique({
      where: { connectionId_sessionId: { connectionId: connection.id, sessionId } },
    });

    if (plan === 'remove' || !session) {
      if (!mapping) return 'unchanged';
      await this.access.withToken(ref, (token) =>
        client.deleteEvent(token, mapping.providerEventId),
      );
      await this.prisma.calendarEvent.deleteMany({ where: { id: mapping.id } });
      await this.synced(connection, now);
      return 'removed';
    }

    const event = eventFor(session, connection.userId, {
      connectionId: connection.id,
      webappUrl: this.webappUrl,
      timeZone,
    });
    if (mapping?.contentHash === event.hash) return 'unchanged';
    let providerEventId: string;
    if (mapping) {
      try {
        await this.access.withToken(ref, (token) =>
          client.updateEvent(token, mapping.providerEventId, event),
        );
        providerEventId = mapping.providerEventId;
      } catch (error: unknown) {
        // Deleted in the calendar: add it again, since the session is still on.
        if (!(error instanceof CalendarProviderError) || error.failure !== 'gone') throw error;
        providerEventId = await this.access.withToken(ref, (token) =>
          client.createEvent(token, event),
        );
      }
    } else {
      providerEventId = await this.access.withToken(ref, (token) =>
        client.createEvent(token, event),
      );
    }
    await this.prisma.calendarEvent.upsert({
      where: { connectionId_sessionId: { connectionId: connection.id, sessionId } },
      create: {
        connectionId: connection.id,
        sessionId,
        providerEventId,
        contentHash: event.hash,
        syncedAt: now,
      },
      update: { providerEventId, contentHash: event.hash, syncedAt: now },
    });
    await this.synced(connection, now);
    return 'written';
  }

  private async synced(connection: CalendarConnection, now: Date): Promise<void> {
    await this.prisma.calendarConnection.updateMany({
      where: { id: connection.id },
      data: { lastSyncedAt: now },
    });
  }

  private async timeZones(userIds: readonly string[]): Promise<Map<string, string | null>> {
    const rows = await this.prisma.candidateOnboarding.findMany({
      where: { userId: { in: [...new Set(userIds)] } },
      select: { userId: true, answers: true },
    });
    return new Map(rows.map((row) => [row.userId, timeZoneOf(row.answers)]));
  }
}
