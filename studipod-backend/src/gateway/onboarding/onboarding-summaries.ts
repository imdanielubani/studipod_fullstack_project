import type { CatalogueSnapshot } from '../../modules/catalogue/catalogue-snapshot';
import { COMPLETION_WEIGHTS, PHOTO_WEIGHT, STEP_IDS, type StepId } from './onboarding.constants';
import type { OnboardingAnswers } from './onboarding.types';

// Server-formatted sidebar summaries ("United Kingdom · London", "Final FRCA · Sep 2027") and
// the completion percentage. Wording matches the webapp design (en-GB).

/** Three-letter months as in the design ("Sep"); en-GB Intl gives "Sept". */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_MS = 86_400_000;

const utcDate = (iso: string): Date => new Date(`${iso}T00:00:00Z`);
const monthYear = (date: Date): string => `${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
const dayMonthYear = (date: Date): string => `${date.getUTCDate()} ${monthYear(date)}`;
const plural = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

/** "15–16 Sep 2027", "15 Sep 2027", or "3 days". */
export function examDaysSummary(dates: readonly string[]): string {
  const [firstIso] = dates;
  const lastIso = dates[dates.length - 1];
  if (!firstIso || !lastIso) return '';
  const first = utcDate(firstIso);
  const last = utcDate(lastIso);
  if (dates.length === 1) return dayMonthYear(first);
  const consecutive = (last.getTime() - first.getTime()) / DAY_MS === dates.length - 1;
  if (consecutive && first.getUTCMonth() === last.getUTCMonth()) {
    return `${first.getUTCDate()}–${dayMonthYear(last)}`;
  }
  return plural(dates.length, 'day', 'days');
}

export function summarise(
  answers: OnboardingAnswers,
  catalogue: CatalogueSnapshot,
): Partial<Record<StepId, string>> {
  const summaries: Partial<Record<StepId, string>> = {};
  const { location, profession, exam, subjects, visibility } = answers;

  if (location) {
    const region = catalogue.region(location.homeCountry, location.regionId);
    const country = catalogue.countryName(location.homeCountry);
    summaries.location = [country, region && region.name !== country ? region.name : null]
      .filter(Boolean)
      .join(' · ');
  }
  if (profession) {
    const job = profession.professionId
      ? catalogue.profession(profession.professionId)?.label
      : null;
    const level = profession.educationLevelId
      ? catalogue.educationLevel(profession.educationLevelId)
      : null;
    const levelShort = level?.shortLabel?.replace(/ degree$/, '');
    const text = [job, levelShort].filter(Boolean).join(' · ');
    if (text) summaries.profession = text;
  }
  const primary = exam?.exams[0];
  const primaryName = primary ? (catalogue.exam(primary.examId)?.name ?? '') : null;
  if (primary && primaryName !== null) {
    // One exam in onboarding, up to 1000 in My exams: the main one, then how many more ("Final FRCA · Sep 2027 · 2 more exams").
    const others = (exam?.exams.length ?? 1) - 1;
    summaries.exam = [
      primaryName,
      primary.month ? monthYear(utcDate(`${primary.month}-01`)) : null,
      others > 0 ? plural(others, 'more exam', 'more exams') : null,
    ]
      .filter(Boolean)
      .join(' · ');
  } else if (exam?.requestedExams?.length) {
    summaries.exam = `Requested: ${exam.requestedExams.join(', ')}`;
  }
  if (subjects && (subjects.subjects.length > 0 || subjects.weakAreas.length > 0)) {
    summaries.subjects = `${plural(subjects.subjects.length, 'subject', 'subjects')} · ${subjects.weakAreas.length} hardest`;
  }
  const style = answers['study-style'];
  if (style) {
    const language = style.languages[0] ? catalogue.language(style.languages[0])?.name : null;
    summaries['study-style'] = [language, `${style.sessionMinutes} min`]
      .filter(Boolean)
      .join(' · ');
  }
  const days = answers['exam-days'];
  if (days && days.days.length > 0) {
    summaries['exam-days'] = examDaysSummary(days.days.map((day) => day.date));
  }
  if (visibility) {
    summaries.visibility =
      visibility.visibility === 'same-exam'
        ? `${primaryName || 'Exam'} candidates`
        : visibility.visibility === 'everyone'
          ? 'Everyone on StudiPod'
          : 'Only people I invite';
  }
  return summaries;
}

/** Answered steps add their weight; a photo adds the rest. Skipped steps add nothing. */
export function completionOf(answeredSteps: readonly StepId[], hasPhoto: boolean): number {
  const steps = answeredSteps.reduce((total, step) => total + COMPLETION_WEIGHTS[step], 0);
  return Math.min(100, steps + (hasPhoto ? PHOTO_WEIGHT : 0));
}

/** The first step not yet saved or skipped; the last step once all are done. */
export function currentStepOf(completedSteps: readonly StepId[]): StepId {
  return STEP_IDS.find((step) => !completedSteps.includes(step)) ?? 'visibility';
}
