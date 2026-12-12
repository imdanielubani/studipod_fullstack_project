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
import { examIdsOf, ratingFor, scoreMatch } from '../../matching/match-score';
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
  readonly exams: readonly { id: string; name: string }[];
  readonly visibility: 'same-exam' | 'everyone' | 'invite-only' | null;
  readonly onboardingFinished: boolean;
}

interface Visibility {
  readonly visible: boolean;
  readonly reasons: readonly string[];
}

export interface MatchCheckView {
  readonly first: CheckPerson;
  readonly second: CheckPerson;
  readonly sharedExams: readonly { id: string; name: string }[];
  readonly examId: string | null;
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
    const shared = examIdsOf(firstAnswers).filter((id) => examIdsOf(secondAnswers).includes(id));
    const result = scoreMatch(firstAnswers, secondAnswers, rules.weights, context);
    const percent = result?.percent ?? 0;
    const blocked = await this.pool.blockedEitherWay(first.id, second.id);
    const partners = (await this.pool.activePartnership(first.id, second.id)) !== null;
    const tie = {
      shared: shared.length > 0,
      blocked,
      partners,
      percent,
      minimum: rules.minimumScore,
    };
    const examName = (id: string) => ({ id, name: catalogue.exam(id)?.name ?? id });
    return {
      first: person(first, examName),
      second: person(second, examName),
      sharedExams: shared.map(examName),
      examId: result?.examId ?? null,
      percent,
      rating: ratingFor(percent, rules.ratings),
      factors: (result?.factors ?? []).map((factor) => ({
        ...factor,
        weight: rules.weights[factor.key],
        contribution: Math.round(rules.weights[factor.key] * factor.score) / 100,
      })),
      firstSeesSecond: visibility(second, tie),
      secondSeesFirst: visibility(first, tie),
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

function person(
  user: CheckUser,
  examName: (id: string) => { id: string; name: string },
): CheckPerson {
  const answers = answersOf(user);
  return {
    id: user.id,
    name: fullName(user.firstName, user.lastName),
    email: maskEmail(user.email),
    status: user.status.toLowerCase(),
    exams: examIdsOf(answers).map(examName),
    visibility: answers.visibility?.visibility ?? null,
    onboardingFinished: user.onboarding?.finishedAt != null,
  };
}

/** Whether the viewer would see `shown` in Discover, and every reason they wouldn’t. */
function visibility(
  shown: CheckUser,
  tie: { shared: boolean; blocked: boolean; partners: boolean; percent: number; minimum: number },
): Visibility {
  const reasons: string[] = [];
  if (!shown.onboarding?.finishedAt) reasons.push('Onboarding isn’t finished');
  if (!shown.emailVerifiedAt) reasons.push('Email isn’t verified');
  const status = STATUS_REASONS[shown.status];
  if (status) reasons.push(status);
  if (answersOf(shown).visibility?.visibility === 'invite-only')
    reasons.push('They chose invite only');
  if (!tie.shared) reasons.push('No exam in common');
  else if (tie.percent < tie.minimum) {
    reasons.push(`Score ${tie.percent}% is below the ${tie.minimum}% minimum`);
  }
  if (tie.blocked) reasons.push('One of them blocked the other');
  if (tie.partners) reasons.push('Already partners');
  return { visible: reasons.length === 0, reasons };
}
