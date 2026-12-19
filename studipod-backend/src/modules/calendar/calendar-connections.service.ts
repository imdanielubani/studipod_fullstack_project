import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { appConfig } from '../../config/app.config';
import { PrismaService } from '../../database/prisma.service';
import { AuditOutcome, type CalendarConnection } from '../../database/prisma/generated/client';
import { CalendarProducer } from '../../queues/producers/calendar.producer';
import { AuditLogService } from '../admin/audit-logs/audit-log.service';
import {
  CalendarAccess,
  CalendarConnectionBroken,
  type ConnectionRef,
} from './calendar-access.service';
import {
  CalendarOAuthStateStore,
  type CalendarOAuthState,
  type CalendarReturnTo,
} from './calendar-oauth-state.store';
import { CalendarProviders } from './calendar-providers';
import {
  CALENDAR_AUDIT,
  CALENDAR_PROVIDERS,
  CALENDAR_RULES,
  FROM_DB_PROVIDER,
  TO_DB_PROVIDER,
  type CalendarCallbackReason,
  type CalendarProviderName,
} from './calendar.constants';
import { calendarAlreadyConnected, calendarUnavailable } from './calendar.errors';
import { codeChallenge, digest, emailFromIdToken, randomToken } from './oauth-pkce';
import { CalendarProviderError, type OAuthTokens } from './providers/calendar-provider';

export type CalendarConnectionState = 'not_connected' | 'connected' | 'broken';

/** Settings › Connected accounts › Calendars, one row. Never carries a token. */
export interface CalendarConnectionView {
  readonly provider: CalendarProviderName;
  /** False when this server has no OAuth client for the provider. */
  readonly available: boolean;
  readonly status: CalendarConnectionState;
  readonly accountEmail: string | null;
  readonly connectedAt: string | null;
  readonly lastSyncedAt: string | null;
  readonly problem: 'revoked' | null;
}

export interface ConnectStart {
  readonly authorizeUrl: string;
  readonly expiresAt: string;
  /** For the HttpOnly cookie that ties the callback to this browser. Never in the body. */
  readonly browserBinding: string;
}

export interface CallbackQuery {
  readonly code?: string;
  readonly state?: string;
  readonly error?: string;
}

/**
 * Connecting, listing and disconnecting Google Calendar and Outlook (OAuth 2.0 authorization
 * code with PKCE). The state is random, kept in Valkey for 10 minutes, used once, tied to the
 * candidate who pressed Connect and to their browser (an HttpOnly cookie), so a link someone
 * else started can't attach their calendar to this account or the other way round.
 */
@Injectable()
export class CalendarConnectionsService {
  private readonly logger = new Logger(CalendarConnectionsService.name);

  constructor(
    @Inject(appConfig.KEY) private readonly app: ConfigType<typeof appConfig>,
    private readonly prisma: PrismaService,
    private readonly providers: CalendarProviders,
    private readonly states: CalendarOAuthStateStore,
    private readonly access: CalendarAccess,
    private readonly producer: CalendarProducer,
    private readonly audit: AuditLogService,
  ) {}

  /** The redirect URI registered with Google and Microsoft. */
  redirectUri(provider: CalendarProviderName): string {
    const base = this.app.publicUrl.replace(/\/+$/, '');
    return `${base}/${this.app.apiPrefix}/v${this.app.apiVersion}/calendar/${provider}/callback`;
  }

  async list(userId: string): Promise<CalendarConnectionView[]> {
    const rows = await this.prisma.calendarConnection.findMany({ where: { userId } });
    return CALENDAR_PROVIDERS.map((provider) =>
      this.view(
        provider,
        rows.find((row) => row.provider === TO_DB_PROVIDER[provider]),
      ),
    );
  }

  async startConnect(
    userId: string,
    provider: CalendarProviderName,
    returnTo: CalendarReturnTo,
    now: Date = new Date(),
  ): Promise<ConnectStart> {
    if (!this.providers.isAvailable(provider)) throw calendarUnavailable();
    const existing = await this.find(userId, provider);
    if (existing?.status === 'CONNECTED') throw calendarAlreadyConnected();
    const state = randomToken();
    const verifier = randomToken();
    const browserBinding = randomToken();
    const record: CalendarOAuthState = {
      userId,
      provider,
      verifier,
      binding: digest(browserBinding),
      returnTo,
    };
    await this.states.save(state, record);
    const authorizeUrl = this.providers.get(provider).authorizeUrl({
      state,
      codeChallenge: codeChallenge(verifier),
      redirectUri: this.redirectUri(provider),
    });
    return {
      authorizeUrl,
      expiresAt: new Date(now.getTime() + CALENDAR_RULES.stateTtlMs).toISOString(),
      browserBinding,
    };
  }

  /**
   * Where the provider sends the browser back. Never throws: the answer is always the webapp
   * page to return to, with `status=connected` or `status=error&reason=…`.
   */
  async completeConnect(
    provider: CalendarProviderName,
    query: CallbackQuery,
    browserBinding: string | undefined,
    now: Date = new Date(),
  ): Promise<string> {
    const state = await this.states.take(query.state ?? '').catch(() => null);
    const returnTo = state?.returnTo ?? 'settings';
    const back = (reason: CalendarCallbackReason | null) =>
      this.returnUrl(provider, returnTo, reason);
    if (
      !state ||
      state.provider !== provider ||
      !browserBinding ||
      digest(browserBinding) !== state.binding
    ) {
      return back('expired');
    }
    if (query.error) return back(query.error === 'access_denied' ? 'denied' : 'failed');
    if (!query.code || query.code.length > 2048) return back('failed');
    if (!this.providers.isAvailable(provider)) return back('unavailable');
    try {
      const client = this.providers.get(provider);
      const tokens = await client.exchangeCode(
        query.code,
        state.verifier,
        this.redirectUri(provider),
      );
      if (!client.canWriteEvents(tokens.scope)) {
        await client.revoke(tokens.refreshToken ?? tokens.accessToken);
        return back('permission');
      }
      if (!tokens.refreshToken) return back('failed');
      await this.save(state.userId, provider, tokens, tokens.refreshToken, now);
      return back(null);
    } catch (error: unknown) {
      const detail = error instanceof CalendarProviderError ? error.message : String(error);
      this.logger.warn(`Calendar connect (${provider}) failed: ${detail}`);
      return back('failed');
    }
  }

  /**
   * Disconnects: removes the StudiPod events first when asked (best effort: up to 500, four
   * at a time), asks the provider to forget the grant where it can, then deletes the tokens.
   * Disconnecting what isn't connected changes nothing.
   */
  async disconnect(
    userId: string,
    provider: CalendarProviderName,
    removeEvents: boolean,
  ): Promise<CalendarConnectionView> {
    const connection = await this.find(userId, provider);
    if (!connection) return this.view(provider, undefined);
    let removed = 0;
    if (removeEvents && connection.status === 'CONNECTED') {
      removed = await this.removeEvents(connection);
    }
    const client = this.providers.get(provider);
    try {
      await client.revoke(this.access.refreshTokenOf(connection));
    } catch {
      // The tokens are deleted below either way.
    }
    await this.prisma.calendarConnection.deleteMany({ where: { id: connection.id } });
    await this.audit.recordSafely({
      action: CALENDAR_AUDIT.disconnected,
      outcome: AuditOutcome.SUCCESS,
      metadata: { userId, provider, removeEvents, eventsRemoved: removed },
    });
    return this.view(provider, undefined);
  }

  private async save(
    userId: string,
    provider: CalendarProviderName,
    tokens: OAuthTokens,
    refreshToken: string,
    now: Date,
  ): Promise<void> {
    const accountEmail = emailFromIdToken(tokens.idToken);
    const previous = await this.find(userId, provider);
    const columns = {
      ...this.access.sealed(userId, provider, tokens, refreshToken),
      scope: tokens.scope.slice(0, 1000),
      accountEmail,
      status: 'CONNECTED' as const,
      problem: null,
      brokenAt: null,
    };
    const connection = await this.prisma.calendarConnection.upsert({
      where: { userId_provider: { userId, provider: TO_DB_PROVIDER[provider] } },
      create: { userId, provider: TO_DB_PROVIDER[provider], ...columns },
      update: columns,
    });
    // Another account of the provider: the old event ids mean nothing in this calendar.
    if (previous && previous.accountEmail !== accountEmail) {
      await this.prisma.calendarEvent.deleteMany({ where: { connectionId: connection.id } });
    }
    await this.audit.recordSafely({
      action: CALENDAR_AUDIT.connected,
      outcome: AuditOutcome.SUCCESS,
      metadata: { userId, provider, reconnected: previous !== null, at: now.toISOString() },
    });
    await this.producer.backfill(connection.id);
  }

  private async removeEvents(connection: CalendarConnection): Promise<number> {
    const events = await this.prisma.calendarEvent.findMany({
      where: { connectionId: connection.id },
      orderBy: { syncedAt: 'desc' },
      take: CALENDAR_RULES.removeLimit,
    });
    if (events.length === 0) return 0;
    const client = this.providers.get(FROM_DB_PROVIDER[connection.provider]);
    const ref: ConnectionRef = { connection };
    try {
      await this.access.ensureFresh(ref);
    } catch (error: unknown) {
      this.logger.warn(`Calendar ${connection.id}: events not removed: ${String(error)}`);
      return 0;
    }
    let removed = 0;
    const queue = [...events];
    const worker = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const eventId = next.providerEventId;
        try {
          await this.access.withToken(ref, (token) => client.deleteEvent(token, eventId));
          removed += 1;
        } catch (error: unknown) {
          // Access is gone: nothing more can be removed.
          if (error instanceof CalendarConnectionBroken) return;
          this.logger.warn(`Calendar ${connection.id}: an event was not removed: ${String(error)}`);
        }
      }
    };
    await Promise.all(Array.from({ length: CALENDAR_RULES.removeConcurrency }, worker));
    return removed;
  }

  private find(userId: string, provider: CalendarProviderName) {
    return this.prisma.calendarConnection.findUnique({
      where: { userId_provider: { userId, provider: TO_DB_PROVIDER[provider] } },
    });
  }

  private returnUrl(
    provider: CalendarProviderName,
    returnTo: CalendarReturnTo,
    reason: CalendarCallbackReason | null,
  ): string {
    const base = this.app.webappUrl.replace(/\/+$/, '');
    const path = returnTo === 'calendar' ? '/calendar/sync' : '/settings/connected-accounts';
    const query = new URLSearchParams({ calendar: provider });
    if (reason) {
      query.set('status', 'error');
      query.set('reason', reason);
    } else {
      query.set('status', 'connected');
    }
    return `${base}${path}?${query.toString()}`;
  }

  private view(
    provider: CalendarProviderName,
    row: CalendarConnection | undefined,
  ): CalendarConnectionView {
    return {
      provider,
      available: this.providers.isAvailable(provider),
      status: !row ? 'not_connected' : row.status === 'CONNECTED' ? 'connected' : 'broken',
      accountEmail: row?.accountEmail ?? null,
      connectedAt: row?.createdAt.toISOString() ?? null,
      lastSyncedAt: row?.lastSyncedAt?.toISOString() ?? null,
      problem: row?.status === 'BROKEN' ? 'revoked' : null,
    };
  }
}
