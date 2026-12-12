import { Injectable } from '@nestjs/common';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import type { CatalogueSnapshot } from '../../modules/catalogue/catalogue-snapshot';
import { CatalogueStore } from '../../modules/catalogue/catalogue-store.service';
import { ONBOARDING_RULES } from './onboarding.constants';
import { availabilityDays, scoreContext } from '../../modules/matching/match-reasons';
import { scoreMatch } from '../../modules/matching/match-score';
import { MatchingPoolService } from '../../modules/matching/matching-pool.service';
import { MatchingSettingsService } from '../../modules/matching/matching-settings.service';
import type { OnboardingAnswers, PartnerMatchView } from './onboarding.types';

/** "free Tue & Thu evenings", from the days and parts of the day they chose. */
export function availabilityPhrase(answers: OnboardingAnswers): string {
  const days = availabilityDays(answers);
  return days ? `free ${days}` : 'flexible';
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
    const others = await this.pool.eligible(userId, examIds);
    if (others.length === 0) return [];

    const [catalogue, settings] = await Promise.all([
      this.store.snapshot(),
      this.settings.current(),
    ]);
    const context = scoreContext(catalogue, new Date());
    return others
      .map((other) => ({
        other,
        percent: scoreMatch(mine, other.answers, settings.weights, context)?.percent ?? 0,
      }))
      .filter((item) => item.percent > 0 && item.percent >= settings.minimumScore)
      .sort((a, b) => b.percent - a.percent)
      .slice(0, ONBOARDING_RULES.maxSuggestedPartners)
      .map(({ other, percent }) =>
        this.view(catalogue, other.user, other.answers as OnboardingAnswers, percent),
      );
  }

  private view(
    catalogue: CatalogueSnapshot,
    user: { id: string; firstName: string; lastName: string; photoKey: string | null },
    answers: OnboardingAnswers,
    percent: number,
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
      matchPercent: percent,
      photoUrl: this.storage.publicUrlOrNull(user.photoKey),
    };
  }
}
