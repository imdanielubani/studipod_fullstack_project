import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import { Prisma, type BillingPlanPrice } from '../../../database/prisma/generated/client';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { MATCHING_LIMITS } from '../../matching/matching.constants';
import { MatchingSettingsService } from '../../matching/matching-settings.service';
import { BillingPlans } from '../../subscriptions/billing-plans.service';
import {
  BILLING_AUDIT as AUDIT,
  type BillingIntervalValue,
} from '../../subscriptions/billing.constants';
import {
  defaultPlanRule,
  invalidPlanOrder,
  planKeyTaken,
} from '../../subscriptions/billing.errors';
import {
  INTERVAL_FROM_DB,
  INTERVAL_TO_DB,
  currentPrice,
  planView,
  type PlanLimits,
  type PlanRow,
  type PlanView,
} from '../../subscriptions/plan-views';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';

export interface PlanInput {
  readonly name: string;
  readonly description: string;
  readonly badge: string | null;
  readonly comingSoonLabel: string | null;
  readonly isVisible: boolean;
  readonly monthlyPriceCents: number | null;
  readonly yearlyPriceCents: number | null;
  readonly features: readonly string[];
  readonly limits: PlanLimits;
  readonly reason?: string;
}

export interface AdminPlanView extends PlanView {
  readonly stripe: {
    readonly productId: string | null;
    readonly monthPriceId: string | null;
    readonly yearPriceId: string | null;
    /** Every current price exists in Stripe. */
    readonly synced: boolean;
  };
  readonly activeSubscribers: number;
  readonly complimentaryUsers: number;
  readonly waitlistCount: number;
  readonly priceHistory: readonly {
    readonly id: string;
    readonly interval: BillingIntervalValue;
    readonly amountCents: number;
    readonly createdAt: string;
    readonly archivedAt: string | null;
    readonly stripePriceId: string | null;
  }[];
  readonly updatedAt: string;
}

const blank = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim() ?? '';
  return trimmed ? trimmed : null;
};

/** Which prices change: the new amount, or null to have no price for that interval. */
export function priceChanges(
  plan: Pick<PlanRow, 'prices'>,
  input: Partial<Pick<PlanInput, 'monthlyPriceCents' | 'yearlyPriceCents'>>,
): { interval: BillingIntervalValue; from: number | null; to: number | null }[] {
  const changes: { interval: BillingIntervalValue; from: number | null; to: number | null }[] = [];
  const wanted: [BillingIntervalValue, number | null | undefined][] = [
    ['month', input.monthlyPriceCents],
    ['year', input.yearlyPriceCents],
  ];
  for (const [interval, to] of wanted) {
    if (to === undefined) continue;
    const from = currentPrice(plan, interval)?.amountCents ?? null;
    if (from !== to) changes.push({ interval, from, to });
  }
  return changes;
}

/**
 * Billing › Plans & pricing: every plan with its content, prices and limits. A new price
 * replaces the old one (Stripe prices never change): the old one is archived, people already
 * paying it keep it, and new checkouts use the new one. Every change is audited.
 */
@Injectable()
export class AdminBillingPlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly plans: BillingPlans,
    private readonly matching: MatchingSettingsService,
    private readonly audit: AuditLogService,
  ) {}

  async list(): Promise<{ items: AdminPlanView[] }> {
    const rows = await this.plans.all();
    return { items: await this.views(rows) };
  }

  async detail(id: string): Promise<AdminPlanView> {
    const [view] = await this.views([await this.plans.byId(id)]);
    return view as AdminPlanView;
  }

  async create(
    admin: AuthenticatedAdministrator,
    input: PlanInput & { readonly key: string },
    context: RequestContext,
  ): Promise<AdminPlanView> {
    if (await this.prisma.billingPlan.findUnique({ where: { key: input.key } })) {
      throw planKeyTaken();
    }
    const last = await this.prisma.billingPlan.aggregate({ _max: { position: true } });
    const prices = [
      ...(input.monthlyPriceCents !== null
        ? [{ interval: 'MONTH' as const, amountCents: input.monthlyPriceCents }]
        : []),
      ...(input.yearlyPriceCents !== null
        ? [{ interval: 'YEAR' as const, amountCents: input.yearlyPriceCents }]
        : []),
    ];
    let created;
    try {
      created = await this.prisma.billingPlan.create({
        data: {
          key: input.key,
          ...this.content(input),
          name: input.name.trim(),
          position: (last._max.position ?? -1) + 1,
          updatedById: admin.id,
          features: { create: this.features(input.features) },
          prices: { create: prices },
        },
      });
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw planKeyTaken();
      }
      throw error;
    }
    await this.record(AUDIT.planCreated, admin, context, {
      planId: created.id,
      name: created.name,
      key: created.key,
      ...(input.reason ? { reason: input.reason.trim() } : {}),
    });
    await this.plans.syncToStripe(created.id);
    return this.detail(created.id);
  }

  async update(
    admin: AuthenticatedAdministrator,
    id: string,
    input: Partial<PlanInput>,
    context: RequestContext,
  ): Promise<AdminPlanView> {
    const plan = await this.plans.byId(id);
    this.checkDefaultRules(plan, input);
    const changes = priceChanges(plan, input);
    const now = new Date();
    const archived: BillingPlanPrice[] = [];
    await this.prisma.$transaction(async (tx) => {
      await tx.billingPlan.update({
        where: { id },
        data: { ...this.content(input, plan), updatedById: admin.id },
      });
      if (input.features) {
        await tx.billingPlanFeature.deleteMany({ where: { planId: id } });
        await tx.billingPlanFeature.createMany({
          data: this.features(input.features).map((feature) => ({ ...feature, planId: id })),
        });
      }
      for (const change of changes) {
        const old = currentPrice(plan, change.interval);
        if (old) {
          await tx.billingPlanPrice.update({ where: { id: old.id }, data: { archivedAt: now } });
          archived.push(old);
        }
        if (change.to !== null) {
          await tx.billingPlanPrice.create({
            data: { planId: id, interval: INTERVAL_TO_DB[change.interval], amountCents: change.to },
          });
        }
      }
    });
    for (const price of archived) await this.plans.archiveInStripe(price.stripePriceId);
    const reason = input.reason?.trim();
    const changed = Object.keys(input).filter((key) => key !== 'reason');
    await this.record(AUDIT.planUpdated, admin, context, {
      planId: id,
      name: input.name ?? plan.name,
      changed,
      ...(reason ? { reason } : {}),
    });
    for (const change of changes) {
      await this.record(AUDIT.priceChanged, admin, context, {
        planId: id,
        name: input.name ?? plan.name,
        interval: change.interval,
        from: change.from,
        to: change.to,
      });
    }
    await this.syncFreeLimit(plan, input, admin.id);
    await this.plans.syncToStripe(id);
    return this.detail(id);
  }

  async reorder(
    admin: AuthenticatedAdministrator,
    planIds: readonly string[],
    context: RequestContext,
  ): Promise<{ items: AdminPlanView[] }> {
    const rows = await this.prisma.billingPlan.findMany({ select: { id: true } });
    const known = new Set(rows.map((row) => row.id));
    if (
      planIds.length !== known.size ||
      new Set(planIds).size !== planIds.length ||
      planIds.some((id) => !known.has(id))
    ) {
      throw invalidPlanOrder();
    }
    await this.prisma.$transaction(
      planIds.map((id, position) =>
        this.prisma.billingPlan.update({ where: { id }, data: { position } }),
      ),
    );
    await this.record(AUDIT.plansReordered, admin, context, { planIds: [...planIds] });
    return this.list();
  }

  private checkDefaultRules(plan: PlanRow, input: Partial<PlanInput>): void {
    if (!plan.isDefault) return;
    if (
      (input.monthlyPriceCents !== undefined && input.monthlyPriceCents !== null) ||
      (input.yearlyPriceCents !== undefined && input.yearlyPriceCents !== null)
    ) {
      throw defaultPlanRule('The Free plan can’t have a price.');
    }
    if (blank(input.comingSoonLabel)) {
      throw defaultPlanRule('The Free plan can’t be marked as coming soon.');
    }
    const requests = input.limits?.partnerRequestsPerWeek;
    const range = MATCHING_LIMITS.weeklyRequestLimit;
    if (
      requests !== undefined &&
      requests !== null &&
      (requests < range.min || requests > range.max)
    ) {
      throw defaultPlanRule(
        `The Free plan’s partner requests must be between ${range.min} and ${range.max} a week, or unlimited.`,
      );
    }
  }

  /** The Free plan's weekly requests are also the Matching request limit. */
  private async syncFreeLimit(
    plan: PlanRow,
    input: Partial<PlanInput>,
    administratorId: string,
  ): Promise<void> {
    const requests = input.limits?.partnerRequestsPerWeek;
    if (!plan.isDefault || requests === undefined || requests === null) return;
    if (requests === plan.partnerRequestsPerWeek) return;
    const { settings } = await this.matching.saved();
    if (settings.weeklyRequestLimit === requests) return;
    await this.matching.save({ ...settings, weeklyRequestLimit: requests }, administratorId);
  }

  private content(input: Partial<PlanInput>, plan?: PlanRow) {
    const limits = input.limits;
    return {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.description !== undefined ? { description: input.description.trim() } : {}),
      ...(input.badge !== undefined ? { badge: blank(input.badge) } : {}),
      ...(input.comingSoonLabel !== undefined && !plan?.isDefault
        ? { comingSoonLabel: blank(input.comingSoonLabel) }
        : {}),
      ...(input.isVisible !== undefined ? { isVisible: input.isVisible } : {}),
      ...(limits
        ? {
            partnerRequestsPerWeek: limits.partnerRequestsPerWeek,
            studyGroupsMax: limits.studyGroupsMax,
            videoMinutesPerMonth: limits.videoMinutesPerMonth,
            videoFairUseHours: limits.videoFairUseHours,
            prioritySupport: limits.prioritySupport,
            groupMockSize: limits.groupMockSize,
            examinerPractice: limits.examinerPractice,
          }
        : {}),
    } as const;
  }

  private features(features: readonly string[]): { position: number; text: string }[] {
    return features
      .map((text) => text.trim())
      .filter(Boolean)
      .map((text, position) => ({ position, text }));
  }

  private async views(rows: readonly PlanRow[]): Promise<AdminPlanView[]> {
    const ids = rows.map((row) => row.id);
    const now = new Date();
    const [subscribers, complimentary, waitlist, history] = await Promise.all([
      this.prisma.billingSubscription.groupBy({
        by: ['planId'],
        where: { planId: { in: ids }, status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] } },
        _count: { _all: true },
      }),
      this.prisma.billingOverride.groupBy({
        by: ['planId'],
        where: {
          planId: { in: ids },
          endedAt: null,
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        _count: { _all: true },
      }),
      this.prisma.billingWaitlistEntry.groupBy({
        by: ['planId'],
        where: { planId: { in: ids } },
        _count: { _all: true },
      }),
      this.prisma.billingPlanPrice.findMany({
        where: { planId: { in: ids } },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    const count = (list: { planId: string; _count: { _all: number } }[], id: string) =>
      list.find((row) => row.planId === id)?._count._all ?? 0;
    return rows.map((row) => {
      const month = currentPrice(row, 'month');
      const year = currentPrice(row, 'year');
      const current = [month, year].filter((price) => price !== null);
      return {
        ...planView(row),
        stripe: {
          productId: row.stripeProductId,
          monthPriceId: month?.stripePriceId ?? null,
          yearPriceId: year?.stripePriceId ?? null,
          synced: current.every((price) => Boolean(price?.stripePriceId)),
        },
        activeSubscribers: count(subscribers, row.id),
        complimentaryUsers: count(complimentary, row.id),
        waitlistCount: count(waitlist, row.id),
        priceHistory: history
          .filter((price) => price.planId === row.id)
          .map((price) => ({
            id: price.id,
            interval: INTERVAL_FROM_DB[price.interval],
            amountCents: price.amountCents,
            createdAt: price.createdAt.toISOString(),
            archivedAt: price.archivedAt?.toISOString() ?? null,
            stripePriceId: price.stripePriceId,
          })),
        updatedAt: row.updatedAt.toISOString(),
      };
    });
  }

  private record(
    action: string,
    admin: AuthenticatedAdministrator,
    context: RequestContext,
    metadata: Prisma.InputJsonObject,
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
