import { Injectable } from '@nestjs/common';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import type { CatalogueSnapshot } from '../../modules/catalogue/catalogue-snapshot';
import { CatalogueStore } from '../../modules/catalogue/catalogue-store.service';
import { ONBOARDING_RULES } from './onboarding.constants';
import { availabilityDays, scoreContext } from '../../modules/matching/match-reasons';
import {
  compareExamTier,
  scoreMatch,
  type MatchKind,
  type MatchResult,
} from '../../modules/matching/match-score';
import { MatchingPoolService } from '../../modules/matching/matching-pool.service';
import { MatchingSettingsService } from '../../modules/matching/matching-settings.service';
import type { OnboardingAnswers, PartnerMatchView } from './onboarding.types';

/** "free Tue & Thu evenings", from the days and parts of the day they chose. */
export function availabilityPhrase(answers: OnboardingAnswers): string {
  const days = availabilityDays(answers);
  return days ? `free ${days}` : 'flexible';
}

/** Someone sharing an exam (or a category), with their best score. */
export interface ScoredSuggestion<T> {
  readonly other: T;
  readonly percent: number;
  /** Missing counts as exact. */
  readonly kind?: MatchKind;
  /** The candidate's exams they share (primary first); missing counts as one. */
  readonly sharedExamIds?: readonly string[];
  /** They share the candidate's primary (onboarding) exam; missing counts as yes. */
  readonly primaryShared?: boolean;
}

/**
 * The partners to suggest, ranked as Home › Recommended partners (`recommendedFirst` for
 * `GET /partners/discover?recommended=true`): everyone sharing an exam before anyone on a
 * related exam (same category); among people sharing an exam, more shared exams first, then
 * the candidate's primary exam; then people at or above the minimum score before the rest;
 * then the best match. Nobody sharing an exam or a category is cut for a low score, so the
 * list is only empty when nobody does.
 */
export function rankSuggestions<T>(
  scored: readonly ScoredSuggestion<T>[],
  minimumScore: number,
  limit: number,
): ScoredSuggestion<T>[] {
  const tier = (item: ScoredSuggestion<T>) => {
    const kind = item.kind ?? 'exact';
    const exact = kind === 'exact';
    return {
      kind,
      sharedExamIds: item.sharedExamIds ?? (exact ? [''] : []),
      primaryShared: item.primaryShared ?? exact,
    };
  };
  const below = (item: ScoredSuggestion<T>) => Number(item.percent < minimumScore);
  return [...scored]
    .sort(
      (a, b) => compareExamTier(tier(a), tier(b)) || below(a) - below(b) || b.percent - a.percent,
    )
    .slice(0, limit);
}

/** Suggested study partners shown after onboarding ("All set" or "No matches yet"). */
@Injectable()
export class OnboardingMatchingService {
  constructor(
    private readonly pool: MatchingPoolService,
    private readonly settings: MatchingSettingsService,
    private readonly store: CatalogueStore,
    private readonly storage: ObjectStorage,
  ) {}

  async suggest(userId: string, mine: OnboardingAnswers): Promise<readonly PartnerMatchView[]> {
    const examIds = (mine.exam?.exams ?? []).map((exam) => exam.examId);
    if (examIds.length === 0) return [];
    const [catalogue, settings] = await Promise.all([
      this.store.snapshot(),
      this.settings.current(),
    ]);
    const others = await this.pool.eligible(userId, examIds, {
      relatedExamIds: catalogue.relatedExamIds(examIds),
      excludeTied: true,
    });
    if (others.length === 0) return [];
    const context = scoreContext(catalogue, new Date());
    const scored = others.flatMap((other) => {
      const result = scoreMatch(mine, other.answers, settings.weights, context);
      return result
        ? [
            {
              other: { member: other, result },
              percent: result.percent,
              kind: result.kind,
              sharedExamIds: result.sharedExamIds,
              primaryShared: result.primaryShared,
            },
          ]
        : [];
    });
    return rankSuggestions(
      scored,
      settings.minimumScore,
      ONBOARDING_RULES.maxSuggestedPartners,
    ).map(({ other: { member, result } }) =>
      this.view(catalogue, member.user, member.answers as OnboardingAnswers, result),
    );
  }

  private view(
    catalogue: CatalogueSnapshot,
    user: { id: string; firstName: string; lastName: string; photoKey: string | null },
    answers: OnboardingAnswers,
    match: Pick<
      MatchResult,
      'percent' | 'kind' | 'theirExamId' | 'sharedExamIds' | 'primaryShared'
    >,
  ): PartnerMatchView {
    const showProfession = answers.visibility?.showProfession ?? true;
    const professionId = answers.profession?.professionId;
    const location = answers.location;
    const region = location ? catalogue.region(location.homeCountry, location.regionId) : null;
    return {
      id: user.id,
      displayName: [user.firstName.trim(), user.lastName.trim()].filter(Boolean).join(' '),
      profession:
        showProfession && professionId ? (catalogue.profession(professionId)?.label ?? '') : '',
      city: region?.name ?? (location ? catalogue.countryName(location.homeCountry) : ''),
      availability: availabilityPhrase(answers),
      matchPercent: match.percent,
      matchKind: match.kind,
      examName: catalogue.exam(match.theirExamId)?.name ?? match.theirExamId,
      categoryName: catalogue.examCategory(match.theirExamId)?.name ?? null,
      sharedExams: match.sharedExamIds.map((id, index) => ({
        id,
        name: catalogue.exam(id)?.name ?? id,
        primary: index === 0 && match.primaryShared,
      })),
      sharedCount: match.sharedExamIds.length,
      photoUrl: this.storage.publicUrlOrNull(user.photoKey),
    };
  }
}
