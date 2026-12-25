import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import type { Prisma } from '../../../database/prisma/generated/client';
import { ObjectStorage } from '../../../integrations/cloudflare-r2/object-storage';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { isUuid } from '../../authentication/admin/account/uuid';
import {
  BillingEntitlements,
  type PlanSource,
} from '../../subscriptions/billing-entitlements.service';
import { BillingPlans } from '../../subscriptions/billing-plans.service';
import {
  BillingSettingsService,
  type BillingSettingsInput,
  type BillingSettingsView,
  type StripeStatusView,
} from '../../subscriptions/billing-settings.service';
import {
  BILLING_AUDIT as AUDIT,
  BILLING_RULES as RULES,
} from '../../subscriptions/billing.constants';
import {
  billingUserNotFound,
  invalidBillingState,
  overrideNotFound,
} from '../../subscriptions/billing.errors';
import { limitsOf, type PlanLimits } from '../../subscriptions/plan-views';
import { pageView, type Page } from '../../resources/resource-library';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import {
  PERSON_SELECT,
  overrideRow,
  personSearch,
  type OverrideRowView,
  type SubscriptionRowView,
  type TransactionRowView,
} from './admin-billing.views';
import { AdminBillingService } from './admin-billing.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const OVERRIDE_INCLUDE = {
  user: { select: PERSON_SELECT },
  plan: { select: { id: true, name: true } },
} as const;

export interface OverrideQuery {
  readonly status?: 'active' | 'ended' | 'all';
  readonly search?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface UserBillingView {
  readonly plan: { readonly id: string; readonly key: string; readonly name: string };
  readonly source: PlanSource;
  readonly subscription: SubscriptionRowView | null;
  readonly complimentary: OverrideRowView | null;
  readonly overrides: readonly OverrideRowView[];
  readonly recentPayments: readonly TransactionRowView[];
}

/**
 * Billing › Entitlements (plan limits and complimentary plans), Billing settings and the
 * Plan card on a user's profile. A complimentary plan is how the StudiPod team gives a plan
 * without payment; paid plans change only through Stripe.
 */
@Injectable()
export class AdminBillingEntitlementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    private readonly plans: BillingPlans,
    private readonly entitlements: BillingEntitlements,
    private readonly settings: BillingSettingsService,
    private readonly billing: AdminBillingService,
    private readonly audit: AuditLogService,
  ) {}

  private photo = (key: string | null) => this.storage.publicUrlOrNull(key);

  async matrix(): Promise<{
    plans: { id: string; key: string; name: string; isDefault: boolean; limits: PlanLimits }[];
  }> {
    const plans = await this.plans.all();
    return {
      plans: plans.map((plan) => ({
        id: plan.id,
        key: plan.key,
        name: plan.name,
        isDefault: plan.isDefault,
        limits: limitsOf(plan),
      })),
    };
  }

  async overrides(query: OverrideQuery, now = new Date()): Promise<Page<OverrideRowView>> {
    const page = Math.max(query.page ?? 1, 1);
    const pageSize = Math.min(Math.max(query.pageSize ?? RULES.pageSize, 1), RULES.maxPageSize);
    const person = personSearch(query.search);
    const active: Prisma.BillingOverrideWhereInput = {
      endedAt: null,
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    };
    const ended: Prisma.BillingOverrideWhereInput = {
      OR: [{ endedAt: { not: null } }, { expiresAt: { lte: now } }],
    };
    const where: Prisma.BillingOverrideWhereInput = {
      ...(person ? { user: person } : {}),
      ...(query.status === 'active' ? active : query.status === 'ended' ? ended : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.billingOverride.findMany({
        where,
        include: OVERRIDE_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.billingOverride.count({ where }),
    ]);
    return pageView(
      rows.map((row) => overrideRow(row, this.photo, now)),
      page,
      pageSize,
      total,
    );
  }

  /** Gives a plan without payment for `days` (or until ended), ending their other one. */
  async grant(
    admin: AuthenticatedAdministrator,
    input: { userId: string; planId: string; days: number | null; reason: string },
    context: RequestContext,
  ): Promise<OverrideRowView> {
    const user = isUuid(input.userId)
      ? await this.prisma.user.findUnique({ where: { id: input.userId }, select: { id: true } })
      : null;
    if (!user) throw billingUserNotFound();
    const plan = await this.plans.byId(input.planId);
    if (plan.isDefault) throw invalidBillingState('Everyone has the Free plan already.');
    const now = new Date();
    const name = await this.adminName(admin.id);
    const created = await this.prisma.$transaction(async (tx) => {
      await tx.billingOverride.updateMany({
        where: { userId: user.id, endedAt: null },
        data: { endedAt: now, endedById: admin.id },
      });
      return tx.billingOverride.create({
        data: {
          userId: user.id,
          planId: plan.id,
          reason: input.reason.trim(),
          startsAt: now,
          expiresAt: input.days ? new Date(now.getTime() + input.days * DAY_MS) : null,
          grantedById: admin.id,
          grantedByName: name,
        },
        include: OVERRIDE_INCLUDE,
      });
    });
    await this.entitlements.refresh(user.id, now);
    await this.record(AUDIT.overrideGranted, admin, context, {
      userId: user.id,
      overrideId: created.id,
      planId: plan.id,
      plan: plan.name,
      days: input.days,
      reason: input.reason.trim(),
    });
    return overrideRow(created, this.photo, now);
  }

  async end(
    admin: AuthenticatedAdministrator,
    id: string,
    reason: string,
    context: RequestContext,
  ): Promise<OverrideRowView> {
    const row = isUuid(id) ? await this.prisma.billingOverride.findUnique({ where: { id } }) : null;
    if (!row) throw overrideNotFound();
    const now = new Date();
    if (row.endedAt || (row.expiresAt && row.expiresAt <= now)) {
      throw invalidBillingState('This complimentary plan has already ended.');
    }
    const updated = await this.prisma.billingOverride.update({
      where: { id },
      data: { endedAt: now, endedById: admin.id },
      include: OVERRIDE_INCLUDE,
    });
    await this.entitlements.refresh(row.userId, now);
    await this.record(AUDIT.overrideEnded, admin, context, {
      userId: row.userId,
      overrideId: id,
      plan: updated.plan.name,
      reason: reason.trim(),
    });
    return overrideRow(updated, this.photo, now);
  }

  /** For the legacy Free/Plus switch: ends every complimentary plan they have now. */
  async endAllFor(
    admin: AuthenticatedAdministrator,
    userId: string,
    reason: string,
    context: RequestContext,
  ): Promise<number> {
    const now = new Date();
    const open = await this.prisma.billingOverride.findMany({
      where: { userId, endedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      select: { id: true },
    });
    for (const row of open) await this.end(admin, row.id, reason, context);
    await this.entitlements.refresh(userId, now);
    return open.length;
  }

  async userBilling(userId: string, now = new Date()): Promise<UserBillingView> {
    const user = isUuid(userId)
      ? await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } })
      : null;
    if (!user) throw billingUserNotFound();
    const [entitlement, records, overrides] = await Promise.all([
      this.entitlements.forUser(userId, now),
      this.billing.userBilling(userId),
      this.prisma.billingOverride.findMany({
        where: { userId },
        include: OVERRIDE_INCLUDE,
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ]);
    const views = overrides.map((row) => overrideRow(row, this.photo, now));
    return {
      plan: { id: entitlement.plan.id, key: entitlement.plan.key, name: entitlement.plan.name },
      source: entitlement.source,
      subscription:
        (entitlement.subscription
          ? records.subscriptions.find((row) => row.id === entitlement.subscription?.id)
          : records.subscriptions.find((row) => row.status !== 'canceled')) ?? null,
      complimentary: entitlement.override
        ? (views.find((row) => row.id === entitlement.override?.id) ?? null)
        : null,
      overrides: views,
      recentPayments: records.recentPayments,
    };
  }

  async settingsView(): Promise<{ settings: BillingSettingsView; stripe: StripeStatusView }> {
    const [settings, stripe] = await Promise.all([
      this.settings.current(),
      this.settings.stripeStatus(),
    ]);
    return { settings, stripe };
  }

  async saveSettings(
    admin: AuthenticatedAdministrator,
    input: BillingSettingsInput & { reason?: string },
    context: RequestContext,
  ): Promise<{ settings: BillingSettingsView; stripe: StripeStatusView }> {
    const { reason, ...fields } = input;
    const { before, after } = await this.settings.save(fields, admin.id);
    const changed = (Object.keys(fields) as (keyof BillingSettingsInput)[]).filter(
      (key) => before[key] !== after[key],
    );
    await this.record(AUDIT.settingsUpdated, admin, context, {
      changed,
      ...(reason?.trim() ? { reason: reason.trim() } : {}),
    });
    return this.settingsView();
  }

  private async adminName(id: string): Promise<string | null> {
    const admin = await this.prisma.administrator.findUnique({
      where: { id },
      select: { firstName: true, lastName: true },
    });
    return admin ? `${admin.firstName} ${admin.lastName}`.trim() : null;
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
