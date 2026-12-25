import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../../common/exceptions/api.exception';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { isUuid } from '../../authentication/admin/account/uuid';
import { CatalogueStore } from '../../catalogue/catalogue-store.service';
import {
  DEFAULT_MATCHING_SETTINGS,
  type FactorKey,
  type MatchingSettings,
  type Rating,
} from '../../matching/matching.constants';
import { scoreContext } from '../../matching/match-reasons';
import {
  examIdsOf,
  examPairings,
  primaryExamId,
  ratingFor,
  scoreMatch,
  sharedExamIds,
  type MatchKind,
  type ScoreContext,
} from '../../matching/match-score';
import { MatchingPoolService, type CandidateAnswers } from '../../matching/matching-pool.service';
import {
  changedSettingKeys,
  checkMatchingSettings,
  pickSettings,
} from '../../matching/matching-settings';
import { MatchingSettingsService } from '../../matching/matching-settings.service';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import { fullName, maskEmail } from '../users/admin-users-present';
import { userNotFound } from '../users/admin-users.errors';
import { ADMIN_MATCHING_AUDIT } from './admin-matching.constants';

export interface MatchingSettingsView {
  readonly settings: MatchingSettings;
  readonly defaults: MatchingSettings;
  readonly updatedAt: string | null;
  readonly updatedBy: { readonly id: string; readonly name: string } | null;
}

interface CheckPerson {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly status: string;
  /** Every exam, main one first, with its category (Exam directory). */
  readonly exams: readonly CheckExam[];
  readonly visibility: 'same-exam' | 'everyone' | 'invite-only' | null;
  readonly onboardingFinished: boolean;
}

interface CheckExam {
  readonly id: string;
  readonly name: string;
  readonly category: string | null;
}

/** Whose primary exam (the onboarding exam, first in their list) a shared exam is. */
export type PrimaryFor = 'first' | 'second';

/** An exam both prepare for, marking whose primary exam it is (either, both or neither). */
export interface SharedCheckExam {
  readonly id: string;
  readonly name: string;
  readonly primaryFor: readonly PrimaryFor[];
}

/** How the two meet on exams for one viewer: the same exam, a related one, or neither. */
type ExamTie = 'exact' | 'category' | 'hidden-category' | 'none';

interface Visibility {
  readonly visible: boolean;
  readonly reasons: readonly string[];
}

export interface MatchCheckView {
  readonly first: CheckPerson;
  readonly second: CheckPerson;
  /** Every exam both prepare for, in the first person's order (their primary exam first). */
  readonly sharedExams: readonly SharedCheckExam[];
  readonly sharedCount: number;
  /**
   * Their exams in the same category but not shared, as pairs (first's exam, second's exam);
   * at most `MAX_RELATED_PAIRS`.
   */
  readonly relatedExams: readonly {
    first: { id: string; name: string };
    second: { id: string; name: string };
    category: string;
  }[];
  /** How the first is matched with the second: the same exam, a related one, or neither. */
  readonly matchKind: MatchKind | null;
  /** The first person's exam the score is on. */
  readonly examId: string | null;
  /** The second person's exam the score is on (the same as `examId` when exact). */
  readonly secondExamId: string | null;
  readonly percent: number;
  readonly rating: Rating;
  readonly factors: readonly {
    key: FactorKey;
    weight: number;
    score: number;
    contribution: number;
    detail: string;
  }[];
  readonly firstSeesSecond: Visibility;
  readonly secondSeesFirst: Visibility;
}

const STATUS_REASONS: Record<string, string> = {
  SUSPENDED: 'Account is suspended',
  BLOCKED: 'Account is blocked',
  DEACTIVATED: 'Account is closed',
};

type CheckUser = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  status: string;
  emailVerifiedAt: Date | null;
  onboarding: { answers: unknown; finishedAt: Date | null } | null;
};

/** Matching › Configuration: the rules and the Match checker. */
@Injectable()
export class AdminMatchingSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: MatchingSettingsService,
    private readonly pool: MatchingPoolService,
    private readonly store: CatalogueStore,
    private readonly audit: AuditLogService,
  ) {}

  async get(): Promise<MatchingSettingsView> {
    const saved = await this.settings.saved();
    return {
      settings: saved.settings,
      defaults: DEFAULT_MATCHING_SETTINGS,
      updatedAt: saved.updatedAt?.toISOString() ?? null,
      updatedBy: saved.updatedBy,
    };
  }

  async save(
    body: MatchingSettings,
    admin: AuthenticatedAdministrator,
    context: RequestContext,
  ): Promise<MatchingSettingsView> {
    const next = checked(body);
    const before = (await this.settings.saved()).settings;
    await this.settings.save(next, admin.id);
    if (before.weeklyRequestLimit !== next.weeklyRequestLimit) {
      // The weekly request limit is also the Free plan's (Billing › Plans & pricing).
      await this.prisma.billingPlan.updateMany({
        where: { isDefault: true },
        data: { partnerRequestsPerWeek: next.weeklyRequestLimit, updatedById: admin.id },
      });
    }
    await this.audit.record({
      action: ADMIN_MATCHING_AUDIT.settingsUpdated,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: { changed: changedSettingKeys(before, next) },
    });
    return this.get();
  }

  async check(
    firstUserId: string,
    secondUserId: string,
    draft?: MatchingSettings,
  ): Promise<MatchCheckView> {
    const rules = draft ? checked(draft) : await this.settings.current();
    const [first, second] = await Promise.all([this.user(firstUserId), this.user(secondUserId)]);
    const catalogue = await this.store.snapshot();
    const context = scoreContext(catalogue, new Date());
    const firstAnswers = answersOf(first);
    const secondAnswers = answersOf(second);
    // The same shared list and primary exams Discover ranks and words cards with.
    const shared = sharedExamIds(firstAnswers, secondAnswers);
    const primaries = { first: primaryExamId(firstAnswers), second: primaryExamId(secondAnswers) };
    const result = scoreMatch(firstAnswers, secondAnswers, rules.weights, context);
    const percent = result?.percent ?? 0;
    const blocked = await this.pool.blockedEitherWay(first.id, second.id);
    const partners = (await this.pool.activePartnership(first.id, second.id)) !== null;
    const examName = (id: string) => ({ id, name: catalogue.exam(id)?.name ?? id });
    const withCategory = (id: string): CheckExam => ({
      ...examName(id),
      category: catalogue.examCategory(id)?.name ?? null,
    });
    return {
      first: person(first, withCategory),
      second: person(second, withCategory),
      sharedExams: shared.map((id) => ({
        ...examName(id),
        primaryFor: (['first', 'second'] as const).filter((who) => primaries[who] === id),
      })),
      sharedCount: shared.length,
      relatedExams: relatedPairs(firstAnswers, secondAnswers, context).map((pair) => ({
        first: examName(pair.examId),
        second: examName(pair.theirExamId),
        category: catalogue.examCategory(pair.examId)?.name ?? '',
      })),
      matchKind: result?.kind ?? null,
      examId: result?.examId ?? null,
      secondExamId: result?.theirExamId ?? null,
      percent,
      rating: ratingFor(percent, rules.ratings),
      factors: (result?.factors ?? []).map((factor) => ({
        ...factor,
        weight: rules.weights[factor.key],
        contribution: Math.round(rules.weights[factor.key] * factor.score) / 100,
      })),
      firstSeesSecond: visibility(second, {
        exam: examTie(firstAnswers, secondAnswers, context),
        blocked,
        partners,
      }),
      secondSeesFirst: visibility(first, {
        exam: examTie(secondAnswers, firstAnswers, context),
        blocked,
        partners,
      }),
    };
  }

  private async user(id: string): Promise<CheckUser> {
    if (!isUuid(id)) throw userNotFound();
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        status: true,
        emailVerifiedAt: true,
        onboarding: { select: { answers: true, finishedAt: true } },
      },
    });
    if (!user) throw userNotFound();
    return user;
  }
}

/** The settings if they keep every rule; otherwise VALIDATION_FAILED naming each problem. */
function checked(settings: MatchingSettings): MatchingSettings {
  const problems = checkMatchingSettings(settings);
  if (problems.length > 0) {
    throw new ApiException({
      status: HttpStatus.BAD_REQUEST,
      code: COMMON_ERROR_CODES.validationFailed,
      message: 'Some matching rules don’t fit together.',
      details: problems,
    });
  }
  return pickSettings(settings);
}

function answersOf(user: CheckUser): CandidateAnswers {
  return user.onboarding?.answers ?? {};
}

/** The most related exam pairs the Match checker returns (two people can have 1000 exams each). */
const MAX_RELATED_PAIRS = 50;

/** Same-category pairs that are not shared, whatever their visibility (what the admin sees). */
function relatedPairs(first: CandidateAnswers, second: CandidateAnswers, context: ScoreContext) {
  const shown = {
    ...second,
    visibility: { ...second.visibility, visibility: 'everyone' as const },
  };
  const shared = new Set(examIdsOf(second));
  const unshared = {
    ...first,
    exam: { exams: (first.exam?.exams ?? []).filter((exam) => !shared.has(exam.examId)) },
  };
  return examPairings(unshared, shown, context).slice(0, MAX_RELATED_PAIRS);
}

/** How `viewer` meets `shown` on exams, as Discover would. */
function examTie(
  viewer: CandidateAnswers,
  shown: CandidateAnswers,
  context: ScoreContext,
): ExamTie {
  const [pairing] = examPairings(viewer, shown, context);
  if (pairing) return pairing.kind;
  const everyone = {
    ...shown,
    visibility: { ...shown.visibility, visibility: 'everyone' as const },
  };
  return examPairings(viewer, everyone, context).length > 0 ? 'hidden-category' : 'none';
}

function person(user: CheckUser, exam: (id: string) => CheckExam): CheckPerson {
  const answers = answersOf(user);
  return {
    id: user.id,
    name: fullName(user.firstName, user.lastName),
    email: maskEmail(user.email),
    status: user.status.toLowerCase(),
    exams: examIdsOf(answers).map(exam),
    visibility: answers.visibility?.visibility ?? null,
    onboardingFinished: user.onboarding?.finishedAt != null,
  };
}

/**
 * Whether the viewer would see `shown` in Discover, and every reason they wouldn’t. The score
 * never hides anyone there: the minimum score only limits recommendations.
 */
function visibility(
  shown: CheckUser,
  tie: { exam: ExamTie; blocked: boolean; partners: boolean },
): Visibility {
  const reasons: string[] = [];
  if (!shown.onboarding?.finishedAt) reasons.push('Onboarding isn’t finished');
  if (!shown.emailVerifiedAt) reasons.push('Email isn’t verified');
  const status = STATUS_REASONS[shown.status];
  if (status) reasons.push(status);
  if (answersOf(shown).visibility?.visibility === 'invite-only')
    reasons.push('They chose invite only');
  if (tie.exam === 'none') reasons.push('No exam or related exam in common');
  if (tie.exam === 'hidden-category') {
    reasons.push('Only shown to their own exam (related exam, not shared)');
  }
  if (tie.blocked) reasons.push('One of them blocked the other');
  if (tie.partners) reasons.push('Already partners');
  return { visible: reasons.length === 0, reasons };
}
