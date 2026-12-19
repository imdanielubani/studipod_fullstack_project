import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { authConfig } from '../../config/auth.config';
import { PrismaService } from '../../database/prisma.service';
import type { CalendarConnection } from '../../database/prisma/generated/client';
import { CalendarNotices } from './calendar-notices';
import { CalendarProviders } from './calendar-providers';
import { CalendarTokenCipher, tokenOwner } from './calendar-token-cipher';
import { CALENDAR_PROBLEMS, CALENDAR_RULES, FROM_DB_PROVIDER } from './calendar.constants';
import { CalendarProviderError, type OAuthTokens } from './providers/calendar-provider';

/** A connection being used for several calls: refreshed tokens are kept for the next call. */
export interface ConnectionRef {
  connection: CalendarConnection;
}

/** The connection can't be used any more; it was marked BROKEN (and the candidate told). */
export class CalendarConnectionBroken extends Error {
  constructor(readonly connectionId: string) {
    super('Calendar connection is broken');
    this.name = 'CalendarConnectionBroken';
  }
}

/**
 * Tokens of a connection: encrypting them for storage, a fresh access token for each call
 * (refreshed a minute before it runs out, and once more when the provider refuses it), and
 * marking the connection broken when access was removed. Breaking happens once: only the
 * change from CONNECTED tells the candidate.
 */
@Injectable()
export class CalendarAccess {
  private readonly logger = new Logger(CalendarAccess.name);
  private cipherInstance: CalendarTokenCipher | null = null;

  constructor(
    @Inject(authConfig.KEY) private readonly auth: ConfigType<typeof authConfig>,
    private readonly prisma: PrismaService,
    private readonly providers: CalendarProviders,
    private readonly notices: CalendarNotices,
  ) {}

  private get cipher(): CalendarTokenCipher {
    this.cipherInstance ??= new CalendarTokenCipher(this.auth.twoStepEncryptionKey);
    return this.cipherInstance;
  }

  /** The columns that store a fresh set of tokens. */
  sealed(
    userId: string,
    provider: string,
    tokens: OAuthTokens,
    refreshToken: string,
  ): Pick<CalendarConnection, 'accessToken' | 'accessTokenExpiresAt' | 'refreshToken'> {
    const owner = tokenOwner(userId, provider);
    return {
      accessToken: this.cipher.encrypt(tokens.accessToken, owner),
      accessTokenExpiresAt: tokens.expiresAt,
      refreshToken: this.cipher.encrypt(refreshToken, owner),
    };
  }

  refreshTokenOf(connection: CalendarConnection): string {
    return this.cipher.decrypt(
      connection.refreshToken,
      tokenOwner(connection.userId, FROM_DB_PROVIDER[connection.provider]),
    );
  }

  /** Refreshes the access token now when it has less than a minute left. */
  async ensureFresh(ref: ConnectionRef, now: Date = new Date()): Promise<void> {
    const expiresIn = ref.connection.accessTokenExpiresAt.getTime() - now.getTime();
    if (expiresIn < CALENDAR_RULES.refreshMarginMs)
      ref.connection = await this.refresh(ref.connection);
  }

  /**
   * Runs `call` with a valid access token. A refused token is refreshed and the call tried
   * once more; a refresh token that no longer works, or a permission that was taken away,
   * breaks the connection (CalendarConnectionBroken). Other provider errors are passed on.
   */
  async withToken<T>(
    ref: ConnectionRef,
    call: (accessToken: string) => Promise<T>,
    now: Date = new Date(),
  ): Promise<T> {
    await this.ensureFresh(ref, now);
    try {
      return await call(this.accessTokenOf(ref.connection));
    } catch (error: unknown) {
      if (!(error instanceof CalendarProviderError)) throw error;
      if (error.failure === 'revoked') await this.breakFor(ref.connection);
      if (error.failure !== 'unauthorized') throw error;
    }
    ref.connection = await this.refresh(ref.connection);
    try {
      return await call(this.accessTokenOf(ref.connection));
    } catch (error: unknown) {
      const failure = error instanceof CalendarProviderError ? error.failure : null;
      if (failure === 'unauthorized' || failure === 'revoked') await this.breakFor(ref.connection);
      throw error;
    }
  }

  /** Marks the connection broken and stops: CalendarConnectionBroken. */
  private async breakFor(connection: CalendarConnection): Promise<never> {
    await this.markBroken(connection);
    throw new CalendarConnectionBroken(connection.id);
  }

  /** Marks it BROKEN; tells the candidate only when it was still connected. */
  async markBroken(connection: CalendarConnection, now: Date = new Date()): Promise<void> {
    const changed = await this.prisma.calendarConnection.updateMany({
      where: { id: connection.id, status: 'CONNECTED' },
      data: { status: 'BROKEN', problem: CALENDAR_PROBLEMS.revoked, brokenAt: now },
    });
    if (changed.count === 0) return;
    this.logger.warn(`Calendar connection ${connection.id} lost access; marked broken`);
    await this.notices.syncStopped(connection.userId, FROM_DB_PROVIDER[connection.provider]);
  }

  private accessTokenOf(connection: CalendarConnection): string {
    return this.cipher.decrypt(
      connection.accessToken,
      tokenOwner(connection.userId, FROM_DB_PROVIDER[connection.provider]),
    );
  }

  private async refresh(connection: CalendarConnection): Promise<CalendarConnection> {
    const provider = FROM_DB_PROVIDER[connection.provider];
    let tokens: OAuthTokens;
    try {
      tokens = await this.providers.get(provider).refresh(this.refreshTokenOf(connection));
    } catch (error: unknown) {
      if (error instanceof CalendarProviderError && error.failure === 'revoked') {
        await this.breakFor(connection);
      }
      throw error;
    }
    const refreshToken = tokens.refreshToken ?? this.refreshTokenOf(connection);
    return this.prisma.calendarConnection.update({
      where: { id: connection.id },
      data: this.sealed(connection.userId, provider, tokens, refreshToken),
    });
  }
}
