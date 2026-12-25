import { Injectable } from '@nestjs/common';
import { BillingEntitlements } from '../../subscriptions/billing-entitlements.service';
import { PrismaService } from '../../../database/prisma.service';
import { isUuid } from '../../authentication/admin/account/uuid';
import { CatalogueStore } from '../../catalogue/catalogue-store.service';
import { allowanceWindow } from '../../matching/matching-settings';
import { MatchingSettingsService } from '../../matching/matching-settings.service';
import type { CandidateAnswers } from '../../matching/matching-pool.service';
import { examIdsOf } from '../../matching/match-score';
import { fullName } from '../users/admin-users-present';
import { userNotFound } from '../users/admin-users.errors';
import { ADMIN_MATCHING_RULES as RULES, type RequestStatus } from './admin-matching.constants';
import { statusOf } from './admin-matching-requests.service';

export interface UserMatchingView {
  readonly visibility: {
    readonly visibility: 'same-exam' | 'everyone' | 'invite-only';
    readonly showProfession: boolean;
    readonly showEducationLevel: boolean;
    readonly showExamDate: boolean;
  } | null;
  readonly exams: readonly { id: string; name: string }[];
  readonly allowance: {
    readonly used: number;
    /** From their plan; null: unlimited. */
    readonly limit: number | null;
    readonly resetsAt: string;
  };
  readonly partners: readonly { id: string; name: string; since: string }[];
  readonly requests: readonly {
    id: string;
    direction: 'sent' | 'received';
    otherUser: { id: string; name: string };
    status: RequestStatus;
    matchPercent: number;
    createdAt: string;
  }[];
  readonly blocks: { readonly made: number; readonly received: number };
  readonly reports: { readonly made: number; readonly received: number };
}

const PERSON = { select: { id: true, firstName: true, lastName: true } } as const;

/** Users › profile › Matching: what Find partners looks like for this candidate. Read only. */
@Injectable()
export class AdminUserMatchingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: MatchingSettingsService,
    private readonly store: CatalogueStore,
    private readonly entitlements: BillingEntitlements,
  ) {}

  async matching(userId: string, now = new Date()): Promise<UserMatchingView> {
    if (!isUuid(userId)) throw userNotFound();
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, onboarding: { select: { answers: true } } },
    });
    if (!user) throw userNotFound();
    const answers = (user.onboarding?.answers ?? {}) as CandidateAnswers;
    const [settings, catalogue] = await Promise.all([
      this.settings.current(),
      this.store.snapshot(),
    ]);
    const window = allowanceWindow(settings.limitResetDay, now);
    const [used, partnerships, requests, blocksMade, blocksReceived, reportsMade, reportsReceived] =
      await Promise.all([
        this.prisma.connectionRequest.count({
          where: { senderId: userId, createdAt: { gte: window.start } },
        }),
        this.prisma.partnership.findMany({
          where: { endedAt: null, OR: [{ userAId: userId }, { userBId: userId }] },
          include: { userA: PERSON, userB: PERSON },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.connectionRequest.findMany({
          where: { OR: [{ senderId: userId }, { recipientId: userId }] },
          include: { sender: PERSON, recipient: PERSON },
          orderBy: { createdAt: 'desc' },
          take: RULES.userRequests,
        }),
        this.prisma.userBlock.count({ where: { blockerId: userId } }),
        this.prisma.userBlock.count({ where: { blockedId: userId } }),
        this.prisma.userReport.count({ where: { reporterId: userId } }),
        this.prisma.userReport.count({ where: { reportedId: userId } }),
      ]);
    const visibility = answers.visibility;
    return {
      visibility: visibility
        ? {
            visibility: visibility.visibility,
            showProfession: visibility.showProfession,
            showEducationLevel: visibility.showEducationLevel,
            showExamDate: visibility.showExamDate,
          }
        : null,
      exams: examIdsOf(answers).map((id) => ({ id, name: catalogue.exam(id)?.name ?? id })),
      allowance: {
        used,
        limit: (await this.entitlements.limits(userId, now)).partnerRequestsPerWeek,
        resetsAt: window.resetsAt.toISOString(),
      },
      partners: partnerships.map((row) => {
        const other = row.userAId === userId ? row.userB : row.userA;
        return {
          id: other.id,
          name: fullName(other.firstName, other.lastName),
          since: row.createdAt.toISOString(),
        };
      }),
      requests: requests.map((row) => {
        const sent = row.senderId === userId;
        const other = sent ? row.recipient : row.sender;
        const expired = row.status === 'PENDING' && row.expiresAt <= now;
        return {
          id: row.id,
          direction: sent ? 'sent' : 'received',
          otherUser: { id: other.id, name: fullName(other.firstName, other.lastName) },
          status: expired ? 'expired' : statusOf(row.status),
          matchPercent: row.matchPercent,
          createdAt: row.createdAt.toISOString(),
        };
      }),
      blocks: { made: blocksMade, received: blocksReceived },
      reports: { made: reportsMade, received: reportsReceived },
    };
  }
}
