import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import type { CatalogueSnapshot } from '../../modules/catalogue/catalogue-snapshot';
import { CatalogueStore } from '../../modules/catalogue/catalogue-store.service';
import { ONBOARDING_RULES } from './onboarding.constants';
import type { ExamDay, OnboardingAnswers, PartnerMatchView } from './onboarding.types';

const CANDIDATE_POOL = 200;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SLOT_PLURALS: Record<ExamDay['slot'], string> = {
  morning: 'mornings',
  afternoon: 'afternoons',
  evening: 'evenings',
};
const MAX_PERCENT = 99;

/**
 * First-version match score (0–99) between two candidates who share an exam:
 * base 60, same exam month +15, a shared language +10, an exam day on the same date +10,
 * same home country +5. Replaced by the matching module when it is built.
 */
export function matchPercent(mine: OnboardingAnswers, theirs: OnboardingAnswers): number {
  const myExams = mine.exam?.exams ?? [];
  const theirExams = theirs.exam?.exams ?? [];
  const shared = myExams.filter((exam) => theirExams.some((other) => other.examId === exam.examId));
  if (shared.length === 0) return 0;
  let score = 60;
  if (
    shared.some(
      (exam) =>
        exam.month &&
        theirExams.some((other) => other.examId === exam.examId && other.month === exam.month),
    )
  ) {
    score += 15;
  }
  const myLanguages = mine['study-style']?.languages ?? [];
  if (theirs['study-style']?.languages.some((code) => myLanguages.includes(code))) score += 10;
  const myDates = new Set((mine['exam-days']?.days ?? []).map((day) => day.date));
  if (theirs['exam-days']?.days.some((day) => myDates.has(day.date))) score += 10;
  if (mine.location && mine.location.homeCountry === theirs.location?.homeCountry) score += 5;
  return Math.min(score, MAX_PERCENT);
}

/** "free Tue & Thu evenings", from the days and parts of the day they chose. */
export function availabilityPhrase(days: readonly ExamDay[]): string {
  if (days.length === 0) return 'flexible';
  const weekdays = [...new Set(days.map((day) => new Date(`${day.date}T00:00:00Z`).getUTCDay()))]
    .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
    .slice(0, 3)
    .map((index) => WEEKDAYS[index]);
  const slots = [...new Set(days.map((day) => day.slot))];
  const slot = slots.length === 1 && slots[0] ? ` ${SLOT_PLURALS[slots[0]]}` : '';
  return `free ${weekdays.join(' & ')}${slot}`;
}

/** Suggested study partners shown after onboarding ("All set" or "No matches yet"). */
@Injectable()
export class OnboardingMatchingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: CatalogueStore,
    private readonly storage: ObjectStorage,
  ) {}

  async suggest(userId: string, mine: OnboardingAnswers): Promise<readonly PartnerMatchView[]> {
    const examIds = (mine.exam?.exams ?? []).map((exam) => exam.examId);
    if (examIds.length === 0) return [];

    // Finished, active, email-verified candidates sharing an exam who are not invite-only.
    // Unverified accounts are never shown: the name on them is not tied to a real address.
    const rows = await this.prisma.$queryRaw<{ user_id: string }[]>`
      SELECT o.user_id
      FROM candidate_onboarding o
      JOIN users u ON u.id = o.user_id
      WHERE o.finished_at IS NOT NULL
        AND u.status = 'ACTIVE'
        AND u.email_verified_at IS NOT NULL
        AND o.user_id <> ${userId}::uuid
        AND COALESCE(o.answers -> 'visibility' ->> 'visibility', 'same-exam') <> 'invite-only'
        AND EXISTS (
          SELECT 1 FROM jsonb_array_elements(COALESCE(o.answers -> 'exam' -> 'exams', '[]'::jsonb)) e
          WHERE e ->> 'examId' = ANY(${examIds}::text[])
        )
      ORDER BY o.finished_at DESC
      LIMIT ${CANDIDATE_POOL}`;
    if (rows.length === 0) return [];

    const others = await this.prisma.candidateOnboarding.findMany({
      where: { userId: { in: rows.map((row) => row.user_id) } },
      include: { user: true },
    });
    const catalogue = await this.store.snapshot();
    return others
      .map((other) => {
        const theirs = (other.answers ?? {}) as OnboardingAnswers;
        return { other, theirs, percent: matchPercent(mine, theirs) };
      })
      .filter((item) => item.percent > 0)
      .sort((a, b) => b.percent - a.percent)
      .slice(0, ONBOARDING_RULES.maxSuggestedPartners)
      .map(({ other, theirs, percent }) => this.view(catalogue, other.user, theirs, percent));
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
    const lastInitial = user.lastName.trim().charAt(0);
    return {
      id: user.id,
      displayName: lastInitial ? `${user.firstName} ${lastInitial}.` : user.firstName,
      profession:
        showProfession && professionId ? (catalogue.profession(professionId)?.label ?? '') : '',
      city: region?.name ?? (location ? catalogue.countryName(location.homeCountry) : ''),
      availability: availabilityPhrase(answers['exam-days']?.days ?? []),
      matchPercent: percent,
      photoUrl: this.storage.publicUrlOrNull(user.photoKey),
    };
  }
}
