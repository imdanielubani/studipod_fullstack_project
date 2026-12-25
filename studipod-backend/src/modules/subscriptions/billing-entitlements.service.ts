import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../database/prisma.service';
import {
  GroupMemberRole,
  Plan,
  StudyGroupStatus,
  type BillingOverride,
  type BillingSubscription,
} from '../../database/prisma/generated/client';
import { allowanceWindow } from '../matching/matching-settings';
import { MatchingSettingsService } from '../matching/matching-settings.service';
import { BillingPlans } from './billing-plans.service';
import { BillingSettingsService } from './billing-settings.service';
import { limitsOf, type PlanLimits, type PlanRow } from './plan-views';

const DAY_MS = 24 * 60 * 60 * 1000;
const REFRESH_BATCH = 500;

export type PlanSource = 'default' | 'subscription' | 'complimentary';

export interface Entitlement {
  readonly plan: PlanRow;
  readonly source: PlanSource;
  readonly subscription: BillingSubscription | null;
  readonly override: BillingOverride | null;
}

export interface UsageView {
  readonly partnerRequests: {
    readonly used: number;
    /** Null: unlimited. */
    readonly limit: number | null;
    readonly resetsAt: string;
  };
  readonly studyGroups: { readonly used: number; readonly limit: number };
  readonly videoMinutes: {
    /** Always 0 until video calls exist. */
    readonly used: number;
    readonly limit: number | null;
    readonly fairUseHours: number | null;
    readonly resetsAt: string;
    /** False: video calls aren't built yet, so nothing is counted. */
    readonly tracked: false;
  };
}

/** Subscription states that keep the plan (past due only within the grace period). */
export function subscriptionKeepsPlan(
  subscription: Pick<BillingSubscription, 'status' | 'pastDueSince' | 'endedAt'>,
  graceDays: number,
  now: Date,
): boolean {
  if (subscription.endedAt && subscription.endedAt <= now) return false;
  if (subscription.status === 'ACTIVE' || subscription.status === 'TRIALING') return true;
  if (subscription.status !== 'PAST_DUE') return false;
  const since = subscription.pastDueSince ?? now;
  return since.getTime() + graceDays * DAY_MS > now.getTime();
}

export function overrideInForce(
  override: Pick<BillingOverride, 'startsAt' | 'expiresAt' | 'endedAt'>,
  now: Date,
): boolean {
  if (override.endedAt) return false;
  if (override.startsAt > now) return false;
  return !override.expiresAt || override.expiresAt > now;
}

/**
 * Which plan applies: the highest (by position) of a paid subscription that keeps its plan
 * and a complimentary plan in force; a tie goes to the subscription. Otherwise the default.
 */
export function chooseEntitlement(input: {
  readonly defaultPlan: PlanRow;
  readonly plans: ReadonlyMap<string, PlanRow>;
  readonly subscriptions: readonly BillingSubscription[];
  readonly overrides: readonly BillingOverride[];
  readonly graceDays: number;
  readonly now: Date;
}): Entitlement {
  const fallback: Entitlement = {
    plan: input.defaultPlan,
    source: 'default',
    subscription: null,
    override: null,
  };
  const candidates: Entitlement[] = [];
  for (const subscription of input.subscriptions) {
    const plan = input.plans.get(subscription.planId);
    if (plan && subscriptionKeepsPlan(subscription, input.graceDays, input.now)) {
      candidates.push({ plan, source: 'subscription', subscription, override: null });
    }
  }
  for (const override of input.overrides) {
    const plan = input.plans.get(override.planId);
    if (plan && overrideInForce(override, input.now)) {
      candidates.push({ plan, source: 'complimentary', subscription: null, override });
    }
  }
  return candidates.reduce<Entitlement>((best, next) => {
    if (best.source === 'default') return next;
    if (next.plan.position > best.plan.position) return next;
    return best;
  }, fallback);
}

/**
 * The plan in force for a candidate and the limits that come with it: what Find partners
 * (requests a week) and Study groups (groups they can create) enforce. Keeps the
 * `users.plan` column (FREE, or PLUS for any other plan) in step.
 */
@Injectable()
export class BillingEntitlements {
  private readonly logger = new Logger(BillingEntitlements.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly plans: BillingPlans,
    private readonly settings: BillingSettingsService,
    private readonly matching: MatchingSettingsService,
  ) {}

  async forUser(userId: string, now = new Date()): Promise<Entitlement> {
    const [all, subscriptions, overrides, settings] = await Promise.all([
      this.plans.all(),
      this.prisma.billingSubscription.findMany({
        where: { userId, status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] } },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.billingOverride.findMany({
        where: { userId, endedAt: null },
        orderBy: { createdAt: 'desc' },
      }),
      this.settings.row(),
    ]);
    const defaultPlan = all.find((plan) => plan.isDefault) ?? (await this.plans.defaultPlan());
    return chooseEntitlement({
      defaultPlan,
      plans: new Map(all.map((plan) => [plan.id, plan])),
      subscriptions,
      overrides,
      graceDays: settings.gracePeriodDays,
      now,
    });
  }

  async limits(userId: string, now = new Date()): Promise<PlanLimits> {
    return limitsOf((await this.forUser(userId, now)).plan);
  }

  /** This week's partner requests against the plan's limit (null: unlimited). */
  async partnerRequests(userId: string, now = new Date()) {
    const [limits, settings] = await Promise.all([
      this.limits(userId, now),
      this.matching.current(),
    ]);
    const { start, resetsAt } = allowanceWindow(settings.limitResetDay, now);
    const used = await this.prisma.connectionRequest.count({
      where: { senderId: userId, createdAt: { gte: start } },
    });
    return { used, limit: limits.partnerRequestsPerWeek, resetsAt: resetsAt.toISOString() };
  }

  async ownedGroups(userId: string): Promise<number> {
    return this.prisma.groupMember.count({
      where: {
        userId,
        role: GroupMemberRole.OWNER,
        group: { status: { not: StudyGroupStatus.DELETED } },
      },
    });
  }

  async usage(userId: string, now = new Date()): Promise<UsageView> {
    const [entitlement, requests, owned] = await Promise.all([
      this.forUser(userId, now),
      this.partnerRequests(userId, now),
      this.ownedGroups(userId),
    ]);
    const limits = limitsOf(entitlement.plan);
    const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    return {
      partnerRequests: requests,
      studyGroups: { used: owned, limit: limits.studyGroupsMax },
      videoMinutes: {
        used: 0,
        limit: limits.videoMinutesPerMonth,
        fairUseHours: limits.videoFairUseHours,
        resetsAt: nextMonth.toISOString(),
        tracked: false,
      },
    };
  }

  /** Brings `users.plan` in step with the plan in force. Returns it. */
  async refresh(userId: string, now = new Date()): Promise<Entitlement> {
    const entitlement = await this.forUser(userId, now);
    const plan = entitlement.plan.isDefault ? Plan.FREE : Plan.PLUS;
    await this.prisma.user.updateMany({
      where: { id: userId, plan: { not: plan } },
      data: { plan, planUpdatedAt: now },
    });
    return entitlement;
  }

  /**
   * Every hour: candidates marked as paying whose complimentary plan expired or whose grace
   * period after a failed payment ran out go back to Free.
   */
  @Cron(CronExpression.EVERY_HOUR)
  async refreshLapsed(now = new Date()): Promise<number> {
    let changed = 0;
    let after: string | undefined;
    try {
      for (;;) {
        const users = await this.prisma.user.findMany({
          where: { plan: Plan.PLUS, ...(after ? { id: { gt: after } } : {}) },
          select: { id: true },
          orderBy: { id: 'asc' },
          take: REFRESH_BATCH,
        });
        for (const user of users) {
          const entitlement = await this.refresh(user.id, now);
          if (entitlement.plan.isDefault) changed += 1;
        }
        if (users.length < REFRESH_BATCH) break;
        after = users.at(-1)?.id;
      }
    } catch (error: unknown) {
      this.logger.error(
        `Lapsed plans not refreshed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    return changed;
  }
}
