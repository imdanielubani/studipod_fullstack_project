import { z } from 'zod';

/**
 * The lists candidates pick from in onboarding: exams, professions, education
 * levels, the taxonomy (countries, regions, languages, profession groups) and
 * the "Request it" requests. Implemented in studipod-backend under
 * /api/v1/admin/catalogue. Reading needs exams.view; changes need exams.manage.
 */
const enc = encodeURIComponent;

export const CATALOGUE_ENDPOINTS = {
  exams: 'admin/catalogue/exams',
  exam: (id: string) => `admin/catalogue/exams/${enc(id)}`,
  examHide: (id: string) => `admin/catalogue/exams/${enc(id)}/hide`,
  examShow: (id: string) => `admin/catalogue/exams/${enc(id)}/show`,
  professions: 'admin/catalogue/professions',
  profession: (id: string) => `admin/catalogue/professions/${enc(id)}`,
  professionHide: (id: string) => `admin/catalogue/professions/${enc(id)}/hide`,
  professionShow: (id: string) => `admin/catalogue/professions/${enc(id)}/show`,
  levels: 'admin/catalogue/education-levels',
  levelOrder: 'admin/catalogue/education-levels/order',
  level: (id: string) => `admin/catalogue/education-levels/${enc(id)}`,
  groups: 'admin/catalogue/profession-groups',
  group: (id: string) => `admin/catalogue/profession-groups/${enc(id)}`,
  languages: 'admin/catalogue/languages',
  language: (code: string) => `admin/catalogue/languages/${enc(code)}`,
  languageHide: (code: string) => `admin/catalogue/languages/${enc(code)}/hide`,
  languageShow: (code: string) => `admin/catalogue/languages/${enc(code)}/show`,
  countries: 'admin/catalogue/countries',
  countryHide: (code: string) => `admin/catalogue/countries/${enc(code)}/hide`,
  countryShow: (code: string) => `admin/catalogue/countries/${enc(code)}/show`,
  countryRegions: (code: string) => `admin/catalogue/countries/${enc(code)}/regions`,
  region: (id: string) => `admin/catalogue/regions/${enc(id)}`,
  requests: (status: RequestListStatus) => `admin/catalogue/requests?status=${enc(status)}`,
  requestCounts: 'admin/catalogue/requests/counts',
  requestAdd: (id: string) => `admin/catalogue/requests/${enc(id)}/add`,
  requestMatch: (id: string) => `admin/catalogue/requests/${enc(id)}/match`,
  requestDecline: (id: string) => `admin/catalogue/requests/${enc(id)}/decline`,
} as const;

/** Error codes the catalogue screens branch on. */
export const CATALOGUE_ERROR_CODES = {
  validation: 'VALIDATION_FAILED',
  notFound: 'NOT_FOUND',
  duplicate: 'CATALOGUE_DUPLICATE',
  inUse: 'CATALOGUE_IN_USE',
  invalid: 'CATALOGUE_INVALID',
  alreadyResolved: 'REQUEST_ALREADY_RESOLVED',
} as const;

/** Limits the backend applies to names and messages. */
export const CATALOGUE_LIMITS = {
  name: 120,
  shortName: 80,
  hint: 120,
  declineMessage: 500,
  maxTimezones: 4,
  organisation: 120,
  summary: 160,
  about: 1000,
  maxCovers: 12,
  cover: 80,
} as const;

export const DECLINE_REASONS = ['not-supported', 'duplicate', 'spam-or-unclear'] as const;
export type DeclineReason = (typeof DECLINE_REASONS)[number];

const isoDateTime = z.iso.datetime({ offset: true });
const count = z.number().int().min(0);
const itemStatus = z.enum(['live', 'hidden']);
export type ItemStatus = z.infer<typeof itemStatus>;
const editorSchema = z.object({ id: z.string(), name: z.string() });

export const examSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  countryCode: z.string(),
  countryName: z.string(),
  /** The category (a profession group) the Exam directory lists it under. */
  groupId: z.string().nullable(),
  groupName: z.string().nullable(),
  /** The body that sets it. Empty: not shown. */
  organisation: z.string(),
  /** One line on the Exam directory card. */
  summary: z.string(),
  /** "About this exam" on its directory page. */
  about: z.string(),
  /** "What it covers", in order. */
  covers: z.array(z.string()),
  /** Months it is usually sat (1-12, ascending). All twelve: all year. Empty: not stated. */
  usualMonths: z.array(z.number().int().min(1).max(12)),
  status: itemStatus,
  candidates: count,
  updatedAt: isoDateTime,
  updatedBy: editorSchema.nullable(),
});
export type CatalogueExam = z.infer<typeof examSchema>;

export const professionSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  groupId: z.string(),
  groupName: z.string(),
  popular: z.boolean(),
  status: itemStatus,
  candidates: count,
  updatedAt: isoDateTime,
});
export type CatalogueProfession = z.infer<typeof professionSchema>;

export const levelSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  shortName: z.string(),
  hint: z.string().nullable(),
  position: z.number().int(),
  status: itemStatus,
  candidates: count,
});
export type EducationLevel = z.infer<typeof levelSchema>;

export const groupSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  professions: count,
  /** Exams in this category; the group can't be deleted while it has any. */
  exams: count,
  professionNames: z.array(z.string()),
  candidates: count,
});
export type ProfessionGroup = z.infer<typeof groupSchema>;

export const languageSchema = z.object({
  code: z.string().min(1),
  name: z.string(),
  status: itemStatus,
  mainCandidates: count,
  otherCandidates: count,
});
export type CatalogueLanguage = z.infer<typeof languageSchema>;

export const countrySchema = z.object({
  code: z.string().length(2),
  name: z.string(),
  hidden: z.boolean(),
  regionKind: z.enum(['region', 'state']),
  regions: count,
  timezones: z.array(z.string()),
  exams: count,
  candidates: count,
});
export type CatalogueCountry = z.infer<typeof countrySchema>;

export const timezoneSchema = z.object({ id: z.string().min(1), name: z.string() });
export type RegionTimezone = z.infer<typeof timezoneSchema>;

export const regionSchema = z.object({
  id: z.string().min(1),
  slug: z.string(),
  countryCode: z.string(),
  name: z.string(),
  timezones: z.array(timezoneSchema),
  status: itemStatus,
  candidates: count,
});
export type CatalogueRegion = z.infer<typeof regionSchema>;

export const requestSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['exam', 'profession']),
  name: z.string(),
  countryCode: z.string().nullable(),
  countryName: z.string().nullable(),
  /** Exams: the category it was asked under. */
  groupId: z.string().nullable().catch(null),
  groupName: z.string().nullable().catch(null),
  status: z.enum(['waiting', 'added', 'matched', 'declined']),
  askedCount: count,
  firstAskedAt: isoDateTime,
  lastAskedAt: isoDateTime,
  resolvedAt: isoDateTime.nullable(),
  resolvedBy: editorSchema.nullable(),
  resultId: z.string().nullable(),
  resultName: z.string().nullable(),
  // An unknown reason from a newer backend shows as "Declined" instead of failing the list.
  declineReason: z.enum(DECLINE_REASONS).nullable().catch(null),
  declineMessage: z.string().nullable(),
  details: z.array(z.string()),
});
export type CatalogueRequest = z.infer<typeof requestSchema>;
export type RequestListStatus = 'waiting' | 'added' | 'declined';

export const requestCountsSchema = z.object({
  waiting: count,
  added: count,
  declined: count,
  candidatesWaiting: count,
  oldestWaitingAt: isoDateTime.nullable(),
});
export type RequestCounts = z.infer<typeof requestCountsSchema>;

/** `meta` of CATALOGUE_IN_USE: how many candidates (or professions) use the item. */
export const inUseMetaSchema = z
  .object({ candidates: count.optional(), professions: count.optional(), exams: count.optional() })
  .catch({});

/** What candidates see about an exam in the Exam directory. */
export type ExamDetailsInput = {
  /** Null: no category. */
  groupId?: string | null;
  organisation?: string;
  summary?: string;
  about?: string;
  covers?: string[];
  usualMonths?: number[];
};
export type ExamInput = { name: string; countryCode: string; live?: boolean } & ExamDetailsInput;
export type ProfessionInput = { name: string; groupId: string; popular?: boolean };
export type LevelInput = { name: string; shortName: string; hint?: string | null };
export type RegionInput = { name: string; timezones: Array<{ id: string; name?: string }> };
export type AddFromRequestInput = {
  name: string;
  countryCode?: string;
  /** Professions: the group. Exams: the category (null: none). */
  groupId?: string | null;
  notify?: boolean;
};
export type MatchRequestInput = { itemId: string; notify?: boolean };
export type DeclineRequestInput = { reason: DeclineReason; message?: string; notify?: boolean };

/** Operations the catalogue screens need. Implemented over HTTP, or by the development mock. */
export interface CatalogueApi {
  listExams(): Promise<CatalogueExam[]>;
  createExam(input: ExamInput): Promise<CatalogueExam>;
  updateExam(id: string, input: Partial<Omit<ExamInput, 'live'>>): Promise<CatalogueExam>;
  setExamLive(id: string, live: boolean): Promise<CatalogueExam>;
  deleteExam(id: string): Promise<void>;

  listProfessions(): Promise<CatalogueProfession[]>;
  createProfession(input: ProfessionInput): Promise<CatalogueProfession>;
  updateProfession(id: string, input: Partial<ProfessionInput>): Promise<CatalogueProfession>;
  setProfessionLive(id: string, live: boolean): Promise<CatalogueProfession>;
  deleteProfession(id: string): Promise<void>;

  listLevels(): Promise<EducationLevel[]>;
  createLevel(input: LevelInput): Promise<EducationLevel>;
  updateLevel(id: string, input: Partial<LevelInput>): Promise<EducationLevel>;
  /** Every level id once, in the new order. */
  reorderLevels(ids: ReadonlyArray<string>): Promise<EducationLevel[]>;
  deleteLevel(id: string): Promise<void>;

  listGroups(): Promise<ProfessionGroup[]>;
  createGroup(name: string): Promise<ProfessionGroup>;
  renameGroup(id: string, name: string): Promise<ProfessionGroup>;
  deleteGroup(id: string): Promise<void>;

  listLanguages(): Promise<CatalogueLanguage[]>;
  createLanguage(input: { code: string; name: string }): Promise<CatalogueLanguage>;
  renameLanguage(code: string, name: string): Promise<CatalogueLanguage>;
  setLanguageLive(code: string, live: boolean): Promise<CatalogueLanguage>;

  listCountries(): Promise<CatalogueCountry[]>;
  setCountryHidden(code: string, hidden: boolean): Promise<CatalogueCountry>;
  listRegions(countryCode: string): Promise<CatalogueRegion[]>;
  createRegion(countryCode: string, input: RegionInput): Promise<CatalogueRegion>;
  updateRegion(id: string, input: Partial<RegionInput>): Promise<CatalogueRegion>;
  deleteRegion(id: string): Promise<void>;

  listRequests(status: RequestListStatus): Promise<CatalogueRequest[]>;
  requestCounts(): Promise<RequestCounts>;
  addRequest(id: string, input: AddFromRequestInput): Promise<CatalogueRequest>;
  matchRequest(id: string, input: MatchRequestInput): Promise<CatalogueRequest>;
  declineRequest(id: string, input: DeclineRequestInput): Promise<CatalogueRequest>;
}
