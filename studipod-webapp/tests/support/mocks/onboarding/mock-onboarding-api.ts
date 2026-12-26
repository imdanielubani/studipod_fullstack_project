import { ApiError } from '@/lib/api/api-error';

import { STEP_IDS, type StepId } from '@/features/onboarding/lib/steps';
import {
  ABOUT_MAX,
  MAX_ONBOARDING_EXAMS,
  MAX_REQUESTED_EXAMS,
  ONBOARDING_ERROR_CODES,
  type AnswerFor,
  type Country,
  type OnboardingAnswers,
  type OnboardingApi,
  type OnboardingProgress,
  type PartnerMatch,
} from '@/features/onboarding/api/contract';
import {
  COUNTRY_CODES,
  COUNTRY_SHORT_NAMES,
  EDUCATION_LEVELS,
  EXAMS,
  FALLBACK_TIMEZONES,
  LANGUAGES,
  PROFESSION_CATEGORIES,
  PROFESSIONS,
  REGION_CATALOGUES,
} from './mock-catalogue';

/**
 * In-memory onboarding API for local development (tests only, never in
 * production builds). Answers live for the page session only.
 *
 * Test scenarios:
 * - A subject or weak area containing "fail" makes saving that step fail once
 *   ("We couldn’t save this step"); Try again then succeeds.
 * - A primary exam other than Final FRCA or USMLE Step 2 CK finds no partners
 *   ("No matches yet"). Final FRCA also finds someone on Primary FRCA, a related exam (same
 *   category, Anaesthetics), after the exact matches.
 * - Photos over 5 MB, or not JPG/PNG, are refused. A saved photo shows from this browser
 *   (an object URL) and can be removed.
 * - "About you" with HTML or over 300 characters is refused, like the API.
 * - More than one exam (or 5 requested ones) is refused, like the API. Exams saved after the
 *   main one (added in My exams) are kept when the step is saved again.
 */

const LATENCY_MS = 700;
const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png'];
const MATCHED_EXAMS = new Set(['gb-final-frca', 'us-usmle-step-2-ck']);
/** An HTML tag or entity, as the API refuses in "About you". */
const HTML = /<\/?[a-z!?][^>]*>|&(?:#\d+|#x[\da-f]+|[a-z]+);/i;

/** Completion weights (design: 0 → 10 → 40 → 55 → 65 → 75 → 85 → 90, photo → 100%). */
const WEIGHTS: Record<StepId, number> = {
  welcome: 10,
  location: 15,
  profession: 15,
  exam: 15,
  subjects: 10,
  'study-style': 10,
  'exam-days': 10,
  visibility: 5,
};
const PHOTO_WEIGHT = 10;

/** People on the same exam; `examName` is filled with the candidate's exam. */
const MATCHES: readonly Omit<PartnerMatch, 'examName'>[] = [
  {
    id: 'p1',
    displayName: 'Chidi Okafor',
    profession: 'Medical doctor',
    city: 'Leeds',
    availability: 'free Tue & Thu evenings',
    matchPercent: 94,
    photoUrl: null,
    matchKind: 'exact',
    categoryName: null,
    sharedExams: [],
  },
  {
    id: 'p2',
    displayName: 'Sarah Kelly',
    profession: 'Medical doctor',
    city: 'Manchester',
    availability: 'free Mon evenings',
    matchPercent: 91,
    photoUrl: null,
    matchKind: 'exact',
    categoryName: null,
    sharedExams: [],
  },
  {
    id: 'p3',
    displayName: 'Rahul Patel',
    profession: 'Medical doctor',
    city: 'Edinburgh',
    availability: 'free Sat mornings',
    matchPercent: 88,
    photoUrl: null,
    matchKind: 'exact',
    categoryName: null,
    sharedExams: [],
  },
];

/** Someone on a related exam, shown after the exact matches (they let everyone find them). */
const RELATED_MATCHES: Readonly<Record<string, readonly PartnerMatch[]>> = {
  'gb-final-frca': [
    {
      id: 'p4',
      displayName: 'Hannah Lewis',
      profession: 'Medical doctor',
      city: 'Bristol',
      availability: 'free early mornings',
      matchPercent: 76,
      photoUrl: null,
      matchKind: 'category',
      examName: 'Primary FRCA',
      categoryName: 'Anaesthetics',
      sharedExams: [],
    },
  ],
};

/** The suggestions for a primary exam: the same exam first, then related ones. */
function matchesFor(examId: string | undefined): readonly PartnerMatch[] {
  if (!examId || !MATCHED_EXAMS.has(examId)) return [];
  const examName = EXAMS.find((item) => item.id === examId)?.name ?? '';
  return [...MATCHES.map((match) => ({ ...match, examName })), ...(RELATED_MATCHES[examId] ?? [])];
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function fail(status: number, code: string, message: string): ApiError {
  return new ApiError({ status, code, message });
}

/** The page session's own link to the chosen file (a stand-in where object URLs don't exist). */
function previewUrlOf(file: File): string {
  return typeof URL.createObjectURL === 'function'
    ? URL.createObjectURL(file)
    : `data:${file.type};name=${encodeURIComponent(file.name)},`;
}

const regionNames = new Intl.DisplayNames(['en-GB'], { type: 'region' });
// Three-letter months as in the design ("Sep"); en-GB's Intl short month is "Sept".
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthYear = (date: Date) => `${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
const dayMonthYear = (date: Date) => `${date.getUTCDate()} ${monthYear(date)}`;

function countryName(code: string): string {
  return regionNames.of(code) ?? code;
}

function regionCatalogue(code: string) {
  return (
    REGION_CATALOGUES[code] ?? {
      kind: 'region' as const,
      regions: [
        {
          id: 'all',
          name: countryName(code),
          timezones: [{ id: FALLBACK_TIMEZONES[code] ?? 'UTC', name: countryName(code) }],
        },
      ],
    }
  );
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** "15–16 Sep 2027", "15 Sep 2027", or "3 days". */
function examDaysSummary(dates: readonly string[]): string {
  if (dates.length === 0) return '';
  const first = new Date(`${dates[0]}T00:00:00Z`);
  const last = new Date(`${dates[dates.length - 1]}T00:00:00Z`);
  if (dates.length === 1) return dayMonthYear(first);
  const consecutive = (last.getTime() - first.getTime()) / 86_400_000 === dates.length - 1;
  const sameMonth = first.getUTCMonth() === last.getUTCMonth();
  if (consecutive && sameMonth) {
    return `${first.getUTCDate()}–${dayMonthYear(last)}`;
  }
  return plural(dates.length, 'day', 'days');
}

function summarise(answers: OnboardingAnswers): Partial<Record<StepId, string>> {
  const summaries: Partial<Record<StepId, string>> = {};
  const { location, profession, exam, subjects } = answers;

  if (location) {
    const region = regionCatalogue(location.homeCountry).regions.find(
      (item) => item.id === location.regionId,
    );
    summaries.location = [countryName(location.homeCountry), region?.name]
      .filter(Boolean)
      .join(' · ');
  }
  if (profession) {
    const job = PROFESSIONS.find((item) => item.id === profession.professionId)?.label;
    const level = EDUCATION_LEVELS.find((item) => item.id === profession.educationLevelId);
    const levelShort = level?.shortLabel?.replace(/ degree$/, '');
    const text = [job, levelShort].filter(Boolean).join(' · ');
    if (text) summaries.profession = text;
  }
  const primary = exam?.exams[0];
  if (!primary && exam?.requestedExams?.length) {
    summaries.exam = `Requested: ${exam.requestedExams.join(', ')}`;
  }
  if (primary) {
    const name = EXAMS.find((item) => item.id === primary.examId)?.name ?? '';
    summaries.exam = primary.month
      ? `${name} · ${monthYear(new Date(`${primary.month}-01T00:00:00Z`))}`
      : name;
  }
  if (subjects && (subjects.subjects.length > 0 || subjects.weakAreas.length > 0)) {
    summaries.subjects = `${plural(subjects.subjects.length, 'subject', 'subjects')} · ${subjects.weakAreas.length} hardest`;
  }
  const style = answers['study-style'];
  if (style) {
    const language = LANGUAGES.find((item) => item.code === style.languages[0])?.name;
    summaries['study-style'] = [language, `${style.sessionMinutes} min`]
      .filter(Boolean)
      .join(' · ');
  }
  const days = answers['exam-days'];
  if (days && days.days.length > 0) {
    summaries['exam-days'] = examDaysSummary(days.days.map((day) => day.date));
  }
  const visibility = answers.visibility;
  if (visibility) {
    const examName = primary ? EXAMS.find((item) => item.id === primary.examId)?.name : null;
    summaries.visibility =
      visibility.visibility === 'same-exam'
        ? `${examName ?? 'Exam'} candidates`
        : visibility.visibility === 'everyone'
          ? 'Everyone on StudiPod'
          : 'Only people I invite';
  }
  return summaries;
}

/**
 * Like the API: the visibility step keeps Settings' two extra choices when it leaves them
 * out (true when never saved), and stores nothing else.
 */
function checkedAnswer<S extends StepId>(
  step: S,
  answer: AnswerFor<S>,
  saved: OnboardingAnswers,
): AnswerFor<S> {
  if (step === 'exam') {
    const exam = answer as AnswerFor<'exam'>;
    if (
      exam.exams.length > MAX_ONBOARDING_EXAMS ||
      (exam.requestedExams?.length ?? 0) > MAX_REQUESTED_EXAMS
    ) {
      throw new ApiError({
        status: 400,
        code: 'VALIDATION_FAILED',
        message: 'Some fields are missing or invalid.',
        fieldErrors: [{ field: 'exams', issue: 'maxItems' }],
      });
    }
    // Like the API: the exams after the main one stay (they come from My exams).
    const main = exam.exams[0];
    const kept = (saved.exam?.exams ?? [])
      .slice(1)
      .filter((choice) => choice.examId !== main?.examId);
    const merged: AnswerFor<'exam'> = { ...exam, exams: [...exam.exams, ...kept] };
    return merged as unknown as AnswerFor<S>;
  }
  if (step === 'profession') {
    return checkedProfession(answer as AnswerFor<'profession'>, saved) as AnswerFor<S>;
  }
  if (step !== 'visibility') return answer;
  const sent = answer as AnswerFor<'visibility'>;
  const visibility: AnswerFor<'visibility'> = {
    visibility: sent.visibility,
    showProfession: sent.showProfession,
    showEducationLevel: sent.showEducationLevel,
    showExamDate: sent.showExamDate,
    showAvailability: sent.showAvailability ?? saved.visibility?.showAvailability ?? true,
    useActivity: sent.useActivity ?? saved.visibility?.useActivity ?? true,
  };
  return visibility as AnswerFor<S>;
}

/**
 * Like the API: "About you" left out keeps the saved text, null or empty clears it; the text
 * is trimmed, and HTML or more than 300 characters is refused.
 */
function checkedProfession(
  sent: AnswerFor<'profession'>,
  saved: OnboardingAnswers,
): AnswerFor<'profession'> {
  const about =
    sent.about === undefined ? (saved.profession?.about ?? '') : (sent.about ?? '').trim();
  if (about.length > ABOUT_MAX || HTML.test(about)) {
    throw new ApiError({
      status: 400,
      code: 'VALIDATION_FAILED',
      message: 'Some fields are missing or invalid.',
      fieldErrors: [{ field: 'about', issue: HTML.test(about) ? 'plainText' : 'maxLength' }],
    });
  }
  return {
    professionId: sent.professionId,
    educationLevelId: sent.educationLevelId,
    ...(about ? { about } : {}),
  };
}

export function createMockOnboardingApi(): OnboardingApi {
  let answers: OnboardingAnswers = {};
  let saved = new Set<StepId>();
  let done = new Set<StepId>();
  let photoUrl: string | null = null;
  let isFinished = false;
  const failedOnce = new Set<StepId>();

  const progress = (): OnboardingProgress => {
    const completion =
      [...saved].reduce((total, step) => total + WEIGHTS[step], 0) + (photoUrl ? PHOTO_WEIGHT : 0);
    return {
      currentStep: STEP_IDS.find((step) => !done.has(step)) ?? 'visibility',
      completedSteps: STEP_IDS.filter((step) => done.has(step)),
      summaries: summarise(answers),
      completion: Math.min(100, completion),
      answers: structuredClone(answers),
      isFinished,
      hasPhoto: photoUrl !== null,
      photoUrl,
    };
  };

  const shouldFail = (step: StepId, answer: unknown) => {
    const text = JSON.stringify(answer).toLowerCase();
    if (!text.includes('fail') || failedOnce.has(step)) return false;
    failedOnce.add(step);
    return true;
  };

  return {
    async getProgress() {
      await delay(LATENCY_MS / 2);
      return progress();
    },

    async saveStep<S extends StepId>(step: S, answer: AnswerFor<S>) {
      await delay(LATENCY_MS);
      if (shouldFail(step, answer)) {
        throw fail(0, 'NETWORK_ERROR', 'The connection dropped.');
      }
      if (step === 'location' && !('regionId' in answer && answer.regionId)) {
        throw fail(422, ONBOARDING_ERROR_CODES.invalidAnswer, 'A region is required.');
      }
      if (step !== 'welcome')
        answers = { ...answers, [step]: checkedAnswer(step, answer, answers) };
      saved = new Set(saved).add(step);
      done = new Set(done).add(step);
      return progress();
    },

    async skipStep(step) {
      await delay(LATENCY_MS / 2);
      const { [step as keyof OnboardingAnswers]: _removed, ...rest } = answers;
      answers = rest;
      const nextSaved = new Set(saved);
      nextSaved.delete(step);
      saved = nextSaved;
      done = new Set(done).add(step);
      return progress();
    },

    async restart() {
      await delay(LATENCY_MS / 2);
      answers = {};
      saved = new Set();
      done = new Set();
      isFinished = false;
      return progress();
    },

    async finish() {
      await delay(LATENCY_MS * 2);
      isFinished = true;
      return { progress: progress(), matches: matchesFor(answers.exam?.exams[0]?.examId) };
    },

    async markHomeIntroSeen() {
      await delay(LATENCY_MS / 3);
    },

    async listCountries() {
      await delay(LATENCY_MS / 3);
      return COUNTRY_CODES.map<Country>((code) => ({
        code,
        name: countryName(code),
        shortName: COUNTRY_SHORT_NAMES[code] ?? code,
      })).sort((a, b) => a.name.localeCompare(b.name, 'en-GB'));
    },

    async listRegions(country) {
      await delay(LATENCY_MS / 3);
      return regionCatalogue(country);
    },

    async listProfessionCategories() {
      await delay(LATENCY_MS / 3);
      return PROFESSION_CATEGORIES;
    },

    async searchProfessions(query, categoryId) {
      await delay(LATENCY_MS / 3);
      const needle = query.trim().toLocaleLowerCase();
      const inCategory = PROFESSIONS.filter(
        (item) => categoryId === undefined || item.categoryId === categoryId,
      );
      const ordered =
        categoryId === undefined
          ? inCategory
          : [...inCategory].sort((a, b) => Number(b.popular) - Number(a.popular));
      const found = needle
        ? ordered.filter((item) => item.label.toLocaleLowerCase().includes(needle))
        : ordered.filter((item) => categoryId !== undefined || item.popular);
      const categoryName = (id: string) =>
        PROFESSION_CATEGORIES.find((category) => category.id === id)?.label;
      return found.map((item) => ({
        id: item.id,
        label: item.label,
        meta: categoryName(item.categoryId),
      }));
    },

    async getProfession(id) {
      await delay(LATENCY_MS / 3);
      const found = PROFESSIONS.find((item) => item.id === id);
      return found ? { id: found.id, label: found.label, categoryId: found.categoryId } : null;
    },

    async requestProfession() {
      await delay(LATENCY_MS);
    },

    async listEducationLevels() {
      await delay(LATENCY_MS / 3);
      return EDUCATION_LEVELS;
    },

    async listExams(countries) {
      await delay(LATENCY_MS * 1.5);
      return EXAMS.filter((exam) => countries.includes(exam.country));
    },

    async requestExam() {
      await delay(LATENCY_MS);
    },

    async listLanguages() {
      await delay(LATENCY_MS / 3);
      return LANGUAGES;
    },

    async uploadPhoto(file) {
      await delay(LATENCY_MS * 1.5);
      if (!PHOTO_TYPES.includes(file.type)) {
        throw fail(415, ONBOARDING_ERROR_CODES.photoUnsupported, 'Choose a JPG or PNG.');
      }
      if (file.size > PHOTO_MAX_BYTES) {
        throw fail(413, ONBOARDING_ERROR_CODES.photoTooLarge, 'That photo is too large.');
      }
      if (photoUrl?.startsWith('blob:')) URL.revokeObjectURL(photoUrl);
      photoUrl = previewUrlOf(file);
      return progress();
    },

    async removePhoto() {
      await delay(LATENCY_MS);
      if (photoUrl?.startsWith('blob:')) URL.revokeObjectURL(photoUrl);
      photoUrl = null;
      return progress();
    },
  };
}
