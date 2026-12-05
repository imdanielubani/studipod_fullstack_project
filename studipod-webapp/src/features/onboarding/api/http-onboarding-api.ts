import { z } from 'zod';

import { withAccessToken } from '@/features/authentication/api/session-request';
import { apiRequest } from '@/lib/api/http-client';

import { STEP_IDS, type StepId } from '../lib/steps';
import type {
  CatalogueItem,
  Country,
  Exam,
  Language,
  OnboardingAnswers,
  OnboardingApi,
  OnboardingProgress,
  PartnerMatch,
  RegionCatalogue,
} from './contract';

/**
 * Candidate onboarding routes of studipod-backend (`src/gateway/onboarding`), relative to
 * NEXT_PUBLIC_API_URL. Progress needs the access token; catalogue lists are public.
 */
export const ONBOARDING_ENDPOINTS = {
  progress: '/onboarding',
  step: (step: StepId) => `/onboarding/steps/${step}`,
  skip: (step: StepId) => `/onboarding/steps/${step}/skip`,
  restart: '/onboarding/restart',
  finish: '/onboarding/finish',
  homeIntroSeen: '/onboarding/home-intro/seen',
  photo: '/onboarding/photo',
  countries: '/catalogue/countries',
  regions: (country: string) => `/catalogue/countries/${encodeURIComponent(country)}/regions`,
  professions: (query: string) => `/catalogue/professions?query=${encodeURIComponent(query)}`,
  professionRequests: '/catalogue/professions/requests',
  educationLevels: '/catalogue/education-levels',
  exams: (countries: readonly string[]) =>
    `/catalogue/exams?countries=${encodeURIComponent(countries.join(','))}`,
  examRequests: '/catalogue/exams/requests',
  languages: '/catalogue/languages',
} as const;

/** Photo uploads can be slow on mobile networks. */
const PHOTO_TIMEOUT_MS = 60_000;

const stepIdSchema = z.enum(STEP_IDS);

// Answers are validated by the backend against the catalogue before they are stored; the
// webapp checks the overall shape and passes the answers through.
const progressSchema: z.ZodType<OnboardingProgress> = z.object({
  currentStep: stepIdSchema,
  completedSteps: z.array(stepIdSchema),
  summaries: z.partialRecord(stepIdSchema, z.string()),
  completion: z.number().min(0).max(100),
  answers: z.record(z.string(), z.unknown()).transform((value) => value as OnboardingAnswers),
  isFinished: z.boolean(),
  hasPhoto: z.boolean(),
});

const matchSchema: z.ZodType<PartnerMatch> = z.object({
  id: z.string(),
  displayName: z.string(),
  profession: z.string(),
  city: z.string(),
  availability: z.string(),
  matchPercent: z.number(),
  photoUrl: z.string().nullable(),
});

const finishSchema = z.object({ progress: progressSchema, matches: z.array(matchSchema) });

const countrySchema: z.ZodType<Country> = z.object({
  code: z.string(),
  name: z.string(),
  shortName: z.string(),
});

const regionCatalogueSchema: z.ZodType<RegionCatalogue> = z.object({
  kind: z.enum(['region', 'state']),
  regions: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      timezones: z.array(z.object({ id: z.string(), name: z.string() })),
    }),
  ),
});

const catalogueItemSchema: z.ZodType<CatalogueItem> = z.object({
  id: z.string(),
  label: z.string(),
  meta: z.string().optional(),
  shortLabel: z.string().optional(),
});

const examSchema: z.ZodType<Exam> = z.object({
  id: z.string(),
  name: z.string(),
  country: z.string(),
});

const languageSchema: z.ZodType<Language> = z.object({ code: z.string(), name: z.string() });

export function createHttpOnboardingApi(baseUrl: string): OnboardingApi {
  const authorized = <T>(
    path: string,
    options: { method: 'GET' | 'POST' | 'PUT'; schema: z.ZodType<T> | null; body?: unknown },
    timeoutMs?: number,
  ) =>
    withAccessToken(baseUrl, (accessToken) =>
      apiRequest(baseUrl, path, { ...options, accessToken, timeoutMs }),
    );
  const list = <T>(path: string, item: z.ZodType<T>) =>
    apiRequest(baseUrl, path, { schema: z.array(item) });

  return {
    getProgress: () =>
      authorized(ONBOARDING_ENDPOINTS.progress, { method: 'GET', schema: progressSchema }),

    saveStep: (step, answer) =>
      authorized(ONBOARDING_ENDPOINTS.step(step), {
        method: 'PUT',
        schema: progressSchema,
        // Welcome has no answer.
        ...(step === 'welcome' ? {} : { body: answer }),
      }),

    skipStep: (step) =>
      authorized(ONBOARDING_ENDPOINTS.skip(step), { method: 'POST', schema: progressSchema }),

    restart: () =>
      authorized(ONBOARDING_ENDPOINTS.restart, { method: 'POST', schema: progressSchema }),

    finish: () => authorized(ONBOARDING_ENDPOINTS.finish, { method: 'POST', schema: finishSchema }),

    markHomeIntroSeen: () =>
      authorized(ONBOARDING_ENDPOINTS.homeIntroSeen, { method: 'POST', schema: null }),

    listCountries: () => list(ONBOARDING_ENDPOINTS.countries, countrySchema),

    listRegions: (country) =>
      apiRequest(baseUrl, ONBOARDING_ENDPOINTS.regions(country), { schema: regionCatalogueSchema }),

    searchProfessions: (query) =>
      list(ONBOARDING_ENDPOINTS.professions(query), catalogueItemSchema),

    requestProfession: ({ name }) =>
      authorized(ONBOARDING_ENDPOINTS.professionRequests, {
        method: 'POST',
        schema: null,
        body: { name },
      }),

    listEducationLevels: () => list(ONBOARDING_ENDPOINTS.educationLevels, catalogueItemSchema),

    listExams: (countries) => list(ONBOARDING_ENDPOINTS.exams(countries), examSchema),

    requestExam: ({ country, name, details }) =>
      authorized(ONBOARDING_ENDPOINTS.examRequests, {
        method: 'POST',
        schema: null,
        body: { country, name, details },
      }),

    listLanguages: () => list(ONBOARDING_ENDPOINTS.languages, languageSchema),

    uploadPhoto: (file) => {
      const form = new FormData();
      form.append('photo', file);
      return authorized(
        ONBOARDING_ENDPOINTS.photo,
        { method: 'PUT', schema: progressSchema, body: form },
        PHOTO_TIMEOUT_MS,
      );
    },
  };
}
