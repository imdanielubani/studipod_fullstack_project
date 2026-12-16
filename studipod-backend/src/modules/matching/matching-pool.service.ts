import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { MatchAnswers } from './match-score';

/** Every onboarding answer matching shows (the same shape as the stored answers). */
export interface CandidateAnswers extends MatchAnswers {
  readonly location?: {
    readonly homeCountry: string;
    readonly regionId: string;
    readonly timezone: string;
  };
  readonly profession?: {
    readonly professionId: string | null;
    readonly educationLevelId: string | null;
    /** Settings › Profile "About you" (plain text). */
    readonly about?: string;
  };
  readonly 'study-style'?: { readonly languages: readonly string[] };
  readonly visibility?: {
    readonly visibility: 'same-exam' | 'everyone' | 'invite-only';
    readonly showProfession: boolean;
    readonly showEducationLevel: boolean;
    readonly showExamDate: boolean;
    readonly showAvailability?: boolean;
  };
}

export interface PoolUser {
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly photoKey: string | null;
  readonly lastActiveAt: Date | null;
  /** Messages' "Show my online status" (Settings › Privacy); off hides them as online. */
  readonly showOnlineStatus: boolean;
  readonly createdAt: Date;
}

export interface PoolMember {
  readonly user: PoolUser;
  readonly answers: CandidateAnswers;
}

/** The most candidates read for one list; Discover ranks within these. */
export const POOL_LIMIT = 500;

const USER_FIELDS = {
  id: true,
  firstName: true,
  lastName: true,
  photoKey: true,
  lastActiveAt: true,
  showOnlineStatus: true,
  createdAt: true,
} as const;

/** "Sarah Okafor". */
export function fullName(user: { firstName: string; lastName: string }): string {
  return [user.firstName.trim(), user.lastName.trim()].filter(Boolean).join(' ');
}

/**
 * Whether someone may be found by people on an exam in the same category as theirs (not
 * the same exam): only with "Everyone on StudiPod". The default, "Candidates preparing for
 * my exam", shows them to their own exam only, and invite only to nobody.
 */
export function findableByCategory(answers: CandidateAnswers): boolean {
  return answers.visibility?.visibility === 'everyone';
}

/** Who else to look for besides the exams themselves (`MatchingPoolService.eligible`). */
export interface PoolOptions {
  readonly includeInviteOnly?: boolean;
  readonly limit?: number;
  /**
   * Exams in the same categories as `examIds` (`CatalogueSnapshot.relatedExamIds`): people
   * on these come too, after everyone sharing one of `examIds`, but only when they chose
   * "Everyone on StudiPod" (`findableByCategory`): "Candidates preparing for my exam" promises
   * to show them to their own exam only.
   */
  readonly relatedExamIds?: readonly string[];
}

/**
 * Who Find partners may show: finished onboarding, active, email verified, preparing for
 * one of the exams (or, with `relatedExamIds`, an exam in the same category when they chose
 * "Everyone on StudiPod"), not blocked
 * either way, and not invite only (unless asked for). People sharing an exam come before
 * people on a related one, then the newest first, so the limit never pushes out an exact
 * match for a related one. Unverified accounts are never shown: the name on them is not
 * tied to a real address.
 *
 * The exam test reads each candidate's exam list once (`jsonb_array_elements`) against two
 * arrays: at most 1000 exams of the viewer's (My exams) and the other exams in their categories.
 */
@Injectable()
export class MatchingPoolService {
  constructor(private readonly prisma: PrismaService) {}

  async eligible(
    viewerId: string | null,
    examIds: readonly string[],
    options: PoolOptions = {},
  ): Promise<PoolMember[]> {
    if (examIds.length === 0) return [];
    const includeInviteOnly = options.includeInviteOnly ?? false;
    const viewer = viewerId ?? '00000000-0000-0000-0000-000000000000';
    const exact = [...new Set(examIds)];
    const related = (options.relatedExamIds ?? []).filter((id) => !exact.includes(id));
    const rows = await this.prisma.$queryRaw<{ user_id: string }[]>`
      SELECT o.user_id
      FROM candidate_onboarding o
      JOIN users u ON u.id = o.user_id
      CROSS JOIN LATERAL (
        SELECT
          bool_or(e ->> 'examId' = ANY(${exact}::text[])) AS exact,
          bool_or(e ->> 'examId' = ANY(${related}::text[])) AS related
        FROM jsonb_array_elements(COALESCE(o.answers -> 'exam' -> 'exams', '[]'::jsonb)) e
      ) m
      WHERE o.finished_at IS NOT NULL
        AND u.status = 'ACTIVE'
        AND u.email_verified_at IS NOT NULL
        AND o.user_id <> ${viewer}::uuid
        AND (${includeInviteOnly} OR COALESCE(o.answers -> 'visibility' ->> 'visibility', 'same-exam') <> 'invite-only')
        AND NOT EXISTS (
          SELECT 1 FROM user_blocks b
          WHERE (b.blocker_id = ${viewer}::uuid AND b.blocked_id = o.user_id)
             OR (b.blocker_id = o.user_id AND b.blocked_id = ${viewer}::uuid)
        )
        AND (m.exact OR (m.related AND o.answers -> 'visibility' ->> 'visibility' = 'everyone'))
      ORDER BY m.exact DESC NULLS LAST, o.finished_at DESC
      LIMIT ${options.limit ?? POOL_LIMIT}`;
    return this.members(rows.map((row) => row.user_id));
  }

  /** Candidates by id with their answers, whatever their state. */
  async members(userIds: readonly string[]): Promise<PoolMember[]> {
    if (userIds.length === 0) return [];
    const found = await this.prisma.user.findMany({
      where: { id: { in: [...userIds] } },
      select: { ...USER_FIELDS, onboarding: { select: { answers: true } } },
    });
    return found.map(({ onboarding, ...user }) => ({
      user,
      answers: (onboarding?.answers ?? {}) as CandidateAnswers,
    }));
  }

  /** Whether either candidate blocked the other. */
  async blockedEitherWay(firstId: string, secondId: string): Promise<boolean> {
    const count = await this.prisma.userBlock.count({
      where: {
        OR: [
          { blockerId: firstId, blockedId: secondId },
          { blockerId: secondId, blockedId: firstId },
        ],
      },
    });
    return count > 0;
  }

  /** The active partnership between two candidates, if any. */
  activePartnership(firstId: string, secondId: string) {
    const [userAId, userBId] = orderedPair(firstId, secondId);
    return this.prisma.partnership.findFirst({ where: { userAId, userBId, endedAt: null } });
  }
}

/** The pair as stored in partnerships: lower id first. */
export function orderedPair(firstId: string, secondId: string): [string, string] {
  return firstId < secondId ? [firstId, secondId] : [secondId, firstId];
}
