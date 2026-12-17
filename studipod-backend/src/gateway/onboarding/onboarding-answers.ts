import type { CatalogueSnapshot } from '../../modules/catalogue/catalogue-snapshot';
import { cleanAbout, looksLikeHtml } from './onboarding-about';
import { ONBOARDING_RULES, SLOT_WINDOWS } from './onboarding.constants';
import { invalidAnswer } from './onboarding.errors';
import type {
  ExamAnswer,
  ExamDaysAnswer,
  LocationAnswer,
  OnboardingAnswers,
  ProfessionAnswer,
  StudyStyleAnswer,
  SubjectsAnswer,
  VisibilityAnswer,
} from './onboarding.types';

// Checks each answer against the catalogue and returns the normalised value to store.
// Shapes were already checked by the DTOs; these throw ONBOARDING_INVALID_ANSWER (422).

const unique = <T>(items: readonly T[]): T[] => [...new Set(items)];

/** Case-insensitive de-duplication that keeps the first spelling. */
function uniqueText(items: readonly string[]): string[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = item.toLocaleLowerCase('en-GB');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function checkLocation(
  answer: LocationAnswer,
  catalogue: CatalogueSnapshot,
  saved: OnboardingAnswers,
): LocationAnswer {
  const countries = unique(answer.countries);
  const kept = new Set(saved.location?.countries ?? []);
  // A country hidden after the candidate chose it can stay; new choices must be shown ones.
  const unknown = countries.find(
    (code) => !(catalogue.isCountry(code) || (kept.has(code) && catalogue.isKnownCountry(code))),
  );
  if (unknown) throw invalidAnswer('countries', 'unknownCountry');
  if (!countries.includes(answer.homeCountry)) throw invalidAnswer('homeCountry', 'notInCountries');
  const region = catalogue.region(answer.homeCountry, answer.regionId);
  const keptRegion =
    saved.location?.homeCountry === answer.homeCountry &&
    saved.location.regionId === answer.regionId;
  if (!region || (!region.live && !keptRegion)) throw invalidAnswer('regionId', 'unknownRegion');
  if (!region.timezones.some((zone) => zone.id === answer.timezone)) {
    throw invalidAnswer('timezone', 'notInRegion');
  }
  return {
    countries,
    homeCountry: answer.homeCountry,
    regionId: region.id,
    timezone: answer.timezone,
  };
}

/** What the profession step accepts: `about` may also be null (clear it). */
export type ProfessionAnswerInput = Omit<ProfessionAnswer, 'about'> & {
  readonly about?: string | null;
};

/**
 * "About you" to store: left out keeps the saved text (the onboarding step never sends it),
 * null or empty clears it. Cleaned again and refused if it holds HTML, whatever the client.
 */
function aboutToStore(sent: string | null | undefined, saved?: string): string | undefined {
  if (sent === undefined) return saved || undefined;
  const clean = cleanAbout(sent ?? '');
  if (clean.length > ONBOARDING_RULES.maxAboutLength) throw invalidAnswer('about', 'tooLong');
  if (looksLikeHtml(clean)) throw invalidAnswer('about', 'plainText');
  return clean || undefined;
}

export function checkProfession(
  answer: ProfessionAnswerInput,
  catalogue: CatalogueSnapshot,
  saved: OnboardingAnswers,
): ProfessionAnswer {
  const professionId = answer.professionId ?? null;
  const educationLevelId = answer.educationLevelId ?? null;
  const profession = professionId ? catalogue.profession(professionId) : null;
  if (
    professionId &&
    (!profession || (!profession.live && saved.profession?.professionId !== professionId))
  ) {
    throw invalidAnswer('professionId', 'unknownProfession');
  }
  const level = educationLevelId ? catalogue.educationLevel(educationLevelId) : null;
  if (
    educationLevelId &&
    (!level || (!level.live && saved.profession?.educationLevelId !== educationLevelId))
  ) {
    throw invalidAnswer('educationLevelId', 'unknownEducationLevel');
  }
  const about = aboutToStore(answer.about, saved.profession?.about);
  return { professionId, educationLevelId, ...(about ? { about } : {}) };
}

/**
 * Onboarding picks one exam (the main one). It must be listed for one of the candidate's
 * countries (when location is saved); a hidden exam the candidate already had stays allowed.
 * Exams saved after the first (accounts from when onboarding allowed two, or added in My
 * exams) are kept after it with their own subjects: saving this step never drops them.
 */
export function checkExam(
  answer: ExamAnswer,
  catalogue: CatalogueSnapshot,
  saved: OnboardingAnswers,
): ExamAnswer {
  const requestedExams = uniqueText(answer.requestedExams ?? []);
  const ids = answer.exams.map((choice) => choice.examId);
  if (new Set(ids).size !== ids.length) throw invalidAnswer('exams', 'duplicateExam');
  const countries = saved.location?.countries;
  const kept = new Set((saved.exam?.exams ?? []).map((choice) => choice.examId));
  for (const [index, choice] of answer.exams.entries()) {
    const exam = catalogue.exam(choice.examId);
    if (!exam || (!exam.live && !kept.has(exam.id)))
      throw invalidAnswer('exams.examId', 'unknownExam');
    // Only the onboarding exam (the first) has to be in the Where you are countries. Exams
    // after it come from My exams, which lists every country; already saved ones are kept
    // as they are (finishing again, or the step saved again, never refuses or drops them).
    const isCountryChecked = index === 0 || !kept.has(exam.id);
    if (isCountryChecked && countries && !countries.includes(exam.country)) {
      throw invalidAnswer('exams.examId', 'notInYourCountries');
    }
  }
  if (answer.exams.length === 0 && requestedExams.length === 0) {
    throw invalidAnswer('exams', 'examRequired');
  }
  const savedChoices = new Map((saved.exam?.exams ?? []).map((choice) => [choice.examId, choice]));
  const chosen = new Set(ids);
  const others = (saved.exam?.exams ?? [])
    .slice(1)
    .filter((choice) => !chosen.has(choice.examId))
    .map((choice) => ({ ...choice }));
  return {
    exams: [
      ...answer.exams.map((choice, index) => {
        // Subjects set in My exams for an exam after the first stay with it while it is kept.
        const kept = index > 0 ? savedChoices.get(choice.examId) : undefined;
        return {
          examId: choice.examId,
          month: choice.month ?? null,
          ...(kept?.subjects?.length ? { subjects: [...kept.subjects] } : {}),
          ...(kept?.weakAreas?.length ? { weakAreas: [...kept.weakAreas] } : {}),
        };
      }),
      ...(answer.exams.length > 0 ? others : []),
    ],
    ...(requestedExams.length > 0 ? { requestedExams } : {}),
  };
}

export function checkSubjects(answer: SubjectsAnswer): SubjectsAnswer {
  return { subjects: uniqueText(answer.subjects), weakAreas: uniqueText(answer.weakAreas) };
}

export function checkStudyStyle(
  answer: StudyStyleAnswer,
  catalogue: CatalogueSnapshot,
  saved: OnboardingAnswers,
): StudyStyleAnswer {
  const languages = unique(answer.languages);
  const kept = new Set(saved['study-style']?.languages ?? []);
  if (
    languages.some((code) => {
      const l = catalogue.language(code);
      return !l || (!l.live && !kept.has(code));
    })
  ) {
    throw invalidAnswer('languages', 'unknownLanguage');
  }
  return { languages, sessionMinutes: answer.sessionMinutes, partnerLevel: answer.partnerLevel };
}

function isRealDate(iso: string): boolean {
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso;
}

/** Real dates, each time inside its part of the day, start before end; sorted by date. */
export function checkExamDays(answer: ExamDaysAnswer): ExamDaysAnswer {
  const keys = new Set<string>();
  for (const day of answer.days) {
    if (!isRealDate(day.date)) throw invalidAnswer('days.date', 'notADate');
    const window = SLOT_WINDOWS[day.slot];
    const inside = (time: string): boolean => time >= window.start && time <= window.end;
    if (!inside(day.start) || !inside(day.end)) throw invalidAnswer('days.start', 'outsideSlot');
    if (day.start >= day.end) throw invalidAnswer('days.end', 'notAfterStart');
    const key = `${day.date}|${day.slot}`;
    if (keys.has(key)) throw invalidAnswer('days', 'duplicateDay');
    keys.add(key);
  }
  const days = answer.days
    .map((day) => ({ date: day.date, slot: day.slot, start: day.start, end: day.end }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  return { days };
}

/**
 * The onboarding step sends the first four; Settings › Privacy sends all six. A choice the
 * request leaves out keeps its saved value (true when never saved), so saving the step again
 * never turns Settings' choices back on.
 */
export function checkVisibility(
  answer: VisibilityAnswer,
  saved?: VisibilityAnswer,
): Required<VisibilityAnswer> {
  return {
    visibility: answer.visibility,
    showProfession: answer.showProfession,
    showEducationLevel: answer.showEducationLevel,
    showExamDate: answer.showExamDate,
    showAvailability: answer.showAvailability ?? saved?.showAvailability ?? true,
    useActivity: answer.useActivity ?? saved?.useActivity ?? true,
  };
}
