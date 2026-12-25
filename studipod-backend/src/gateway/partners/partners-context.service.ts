import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { CatalogueStore } from '../../modules/catalogue/catalogue-store.service';
import type { MatchingSettings } from '../../modules/matching/matching.constants';
import { allowanceWindow } from '../../modules/matching/matching-settings';
import { MatchingSettingsService } from '../../modules/matching/matching-settings.service';
import type { CandidateAnswers } from '../../modules/matching/matching-pool.service';
import { BillingEntitlements } from '../../modules/subscriptions/billing-entitlements.service';
import { ChatPresence } from '../../websocket/presence';
import type { AllowanceView } from './partners.errors';
import {
  presenceView,
  type PresenceUser,
  type PresenceView,
  type Relation,
  type ViewContext,
} from './partner-views';

export interface RelationInfo {
  readonly relation: Relation;
  readonly requestId: string | null;
  readonly connectedSince: Date | null;
}

const NO_RELATION: RelationInfo = { relation: 'none', requestId: null, connectedSince: null };

/** What every Find partners call needs: rules, catalogue, the viewer and their ties to others. */
@Injectable()
export class PartnersContextService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: CatalogueStore,
    private readonly settings: MatchingSettingsService,
    private readonly storage: ObjectStorage,
    private readonly chat: ChatPresence,
    private readonly entitlements: BillingEntitlements,
  ) {}

  /**
   * Who of these people has the app connected now (Messages' presence), asked only for
   * people whose status the viewer may see. Empty when the viewer hides their own.
   */
  async connectedNow(
    viewerShowsOnline: boolean,
    users: readonly { id: string; showOnlineStatus: boolean }[],
  ): Promise<ReadonlySet<string>> {
    if (!viewerShowsOnline) return new Set();
    return this.chat.onlineOf(users.filter((u) => u.showOnlineStatus).map((u) => u.id));
  }

  /** Each person's status as the viewer may see it (`presenceView`), by id. */
  async presences(
    viewerShowsOnline: boolean,
    users: readonly (PresenceUser & { id: string })[],
    ctx: Pick<ViewContext, 'now' | 'settings'>,
  ): Promise<Map<string, PresenceView>> {
    const connected = await this.connectedNow(viewerShowsOnline, users);
    return new Map(
      users.map((user) => [
        user.id,
        presenceView(user, viewerShowsOnline, ctx, connected.has(user.id)),
      ]),
    );
  }

  async view(now = new Date()): Promise<ViewContext> {
    const [catalogue, settings] = await Promise.all([
      this.store.snapshot(),
      this.settings.current(),
    ]);
    return { catalogue, settings, now, photoUrl: (key) => this.storage.publicUrlOrNull(key) };
  }

  async viewer(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        emailVerifiedAt: true,
        showOnlineStatus: true,
        onboarding: { select: { answers: true } },
      },
    });
    return { user, answers: (user.onboarding?.answers ?? {}) as CandidateAnswers };
  }

  /** This week's requests against the limit of the candidate's plan (null: unlimited). */
  async allowance(userId: string, settings: MatchingSettings, now: Date): Promise<AllowanceView> {
    const { start, resetsAt } = allowanceWindow(settings.limitResetDay, now);
    const [used, limits] = await Promise.all([
      this.prisma.connectionRequest.count({
        where: { senderId: userId, createdAt: { gte: start } },
      }),
      this.entitlements.limits(userId, now),
    ]);
    return { limit: limits.partnerRequestsPerWeek, used, resetsAt: resetsAt.toISOString() };
  }

  /** Marks the candidate’s unanswered requests past their expiry as expired. */
  async expireStale(userId: string, now = new Date()): Promise<void> {
    await this.prisma.connectionRequest.updateMany({
      where: {
        status: 'PENDING',
        expiresAt: { lte: now },
        OR: [{ senderId: userId }, { recipientId: userId }],
      },
      data: { status: 'EXPIRED' },
    });
  }

  /** How the viewer stands with each of these people: partner, request either way, or none. */
  async relations(
    viewerId: string,
    otherIds: readonly string[],
  ): Promise<Map<string, RelationInfo>> {
    const ids = [...otherIds];
    const result = new Map<string, RelationInfo>();
    if (ids.length === 0) return result;
    const now = new Date();
    const [requests, partnerships] = await Promise.all([
      this.prisma.connectionRequest.findMany({
        where: {
          status: 'PENDING',
          expiresAt: { gt: now },
          OR: [
            { senderId: viewerId, recipientId: { in: ids } },
            { recipientId: viewerId, senderId: { in: ids } },
          ],
        },
        select: { id: true, senderId: true, recipientId: true },
      }),
      this.prisma.partnership.findMany({
        where: {
          endedAt: null,
          OR: [
            { userAId: viewerId, userBId: { in: ids } },
            { userBId: viewerId, userAId: { in: ids } },
          ],
        },
        select: { userAId: true, userBId: true, createdAt: true },
      }),
    ]);
    for (const request of requests) {
      const sent = request.senderId === viewerId;
      result.set(sent ? request.recipientId : request.senderId, {
        relation: sent ? 'requested' : 'received',
        requestId: request.id,
        connectedSince: null,
      });
    }
    for (const partnership of partnerships) {
      const other = partnership.userAId === viewerId ? partnership.userBId : partnership.userAId;
      result.set(other, {
        relation: 'connected',
        requestId: null,
        connectedSince: partnership.createdAt,
      });
    }
    return result;
  }

  relationOf(map: Map<string, RelationInfo>, id: string): RelationInfo {
    return map.get(id) ?? NO_RELATION;
  }
}
