import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { Plan } from '../../database/prisma/generated/client';
import { MatchingSettingsService } from '../matching/matching-settings.service';
import { BillingSettingsService } from './billing-settings.service';
import { PLAN_SEEDS, type PlanSeed } from './plan-seed';

/** Why candidates who had Plus before billing keep it (shown on their complimentary plan). */
export const LEGACY_PLUS_REASON = 'Plus given by the StudiPod team before billing started';

/**
 * Adds the starter plans (Free, Plus, Premium) and the settings row when there are no plans
 * yet, with Free's weekly partner requests taken from Matching. The same first time, everyone
 * an administrator had set to Plus keeps it as a complimentary plan with no end date. Never
 * changes plans that exist. Safe when several replicas start together.
 */
@Injectable()
export class BillingSeedSync implements OnApplicationBootstrap {
  private readonly logger = new Logger(BillingSeedSync.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: BillingSettingsService,
    private readonly matching: MatchingSettingsService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.sync();
    } catch (error: unknown) {
      this.logger.warn(`Starter plans not added: ${(error as Error).message}`);
    }
  }

  /** Returns how many plans were added. */
  async sync(): Promise<number> {
    await this.settings.row();
    if ((await this.prisma.billingPlan.count()) > 0) return 0;
    const weekly = (await this.matching.current()).weeklyRequestLimit;
    let added = 0;
    for (const [position, seed] of PLAN_SEEDS.entries()) {
      if (await this.add(seed, position, weekly)) added += 1;
    }
    if (added > 0) {
      this.logger.log(`Added ${added} starter plan(s)`);
      await this.keepLegacyPlus();
    }
    return added;
  }

  private async add(seed: PlanSeed, position: number, weekly: number): Promise<boolean> {
    const requests = seed.isDefault ? weekly : seed.partnerRequestsPerWeek;
    const features = seed.isDefault
      ? seed.features.map((text) =>
          text.replace(/^\d+ partner requests/, `${weekly} partner requests`),
        )
      : seed.features;
    const prices = [
      ...(seed.monthlyCents !== null
        ? [{ interval: 'MONTH' as const, amountCents: seed.monthlyCents }]
        : []),
      ...(seed.yearlyCents !== null
        ? [{ interval: 'YEAR' as const, amountCents: seed.yearlyCents }]
        : []),
    ];
    try {
      await this.prisma.billingPlan.create({
        data: {
          key: seed.key,
          name: seed.name,
          description: seed.description,
          badge: seed.badge,
          comingSoonLabel: seed.comingSoonLabel,
          position,
          isVisible: true,
          isDefault: seed.isDefault,
          partnerRequestsPerWeek: requests,
          studyGroupsMax: seed.studyGroupsMax,
          videoMinutesPerMonth: seed.videoMinutesPerMonth,
          videoFairUseHours: seed.videoFairUseHours,
          prioritySupport: seed.prioritySupport,
          groupMockSize: seed.groupMockSize,
          examinerPractice: seed.examinerPractice,
          features: { create: features.map((text, index) => ({ position: index, text })) },
          prices: { create: prices },
        },
      });
      return true;
    } catch {
      // Another replica added it first (the key is unique).
      return false;
    }
  }

  private async keepLegacyPlus(): Promise<void> {
    const plus = await this.prisma.billingPlan.findUnique({ where: { key: 'plus' } });
    if (!plus) return;
    const users = await this.prisma.user.findMany({
      where: { plan: Plan.PLUS, billingOverrides: { none: {} } },
      select: { id: true },
    });
    if (users.length === 0) return;
    await this.prisma.billingOverride.createMany({
      data: users.map((user) => ({ userId: user.id, planId: plus.id, reason: LEGACY_PLUS_REASON })),
    });
    this.logger.log(`Kept Plus for ${users.length} candidate(s) as a complimentary plan`);
  }
}
