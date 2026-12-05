import { subDays, subHours } from 'date-fns';

import { ApiError } from '@/services/http/api-error';

import {
  CATALOGUE_ERROR_CODES as CODES,
  type CatalogueApi,
  type CatalogueCountry,
  type CatalogueExam,
  type CatalogueLanguage,
  type CatalogueProfession,
  type CatalogueRegion,
  type CatalogueRequest,
  type EducationLevel,
  type ExamDetailsInput,
  type ProfessionGroup,
} from './contract';

/**
 * Development-only catalogue API (NEXT_PUBLIC_AUTH_MOCK=true). Data lives in
 * memory for the page load and follows the backend's rules: duplicates and
 * in-use deletes fail with the same error codes.
 */
const LATENCY_MS = 450;
const EDITOR = { id: 'adm_1', name: 'Daniel Ubani' };
const iso = (date: Date) => date.toISOString();
const wait = () => new Promise((resolve) => setTimeout(resolve, LATENCY_MS));
const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function fail(status: number, code: string, message: string, extra: object = {}): never {
  throw new ApiError({ status, code, message, requestId: 'mock_req', ...extra });
}
const notFound = (what: string) => fail(404, CODES.notFound, `That ${what} doesn’t exist.`);
const duplicate = (field: string, message: string) =>
  fail(409, CODES.duplicate, message, {
    fieldErrors: [{ field, issue: 'duplicate' }],
    meta: { field },
  });
const inUse = (message: string, meta: Record<string, number>) =>
  fail(409, CODES.inUse, message, { meta });

const COUNTRIES: Array<[string, string, CatalogueCountry['regionKind'], string[]]> = [
  ['GB', 'United Kingdom', 'region', ['Europe/London']],
  [
    'US',
    'United States',
    'state',
    ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles'],
  ],
  ['NG', 'Nigeria', 'state', ['Africa/Lagos']],
  ['IN', 'India', 'state', ['Asia/Kolkata']],
  ['CA', 'Canada', 'region', ['America/Toronto', 'America/Vancouver', 'America/Halifax']],
  ['AU', 'Australia', 'state', ['Australia/Sydney', 'Australia/Perth', 'Australia/Brisbane']],
  ['GH', 'Ghana', 'region', ['Africa/Accra']],
  ['PK', 'Pakistan', 'region', ['Asia/Karachi']],
  ['FR', 'France', 'region', ['Europe/Paris']],
  ['IE', 'Ireland', 'region', ['Europe/Dublin']],
];

type ExamDetails = Pick<
  CatalogueExam,
  'groupId' | 'groupName' | 'organisation' | 'summary' | 'about' | 'covers' | 'usualMonths'
>;
const NO_DETAILS: ExamDetails = {
  groupId: null,
  groupName: null,
  organisation: '',
  summary: '',
  about: '',
  covers: [],
  usualMonths: [],
};
const health = (organisation: string, rest: Partial<ExamDetails> = {}): ExamDetails => ({
  ...NO_DETAILS,
  groupId: 'health',
  groupName: 'Health',
  organisation,
  ...rest,
});
const EXAM_DETAILS: Record<string, ExamDetails> = {
  'gb-final-frca': health('Royal College of Anaesthetists', {
    summary: 'The final anaesthesia exam: written papers and structured oral exams.',
    about:
      'The Final FRCA is the last Royal College of Anaesthetists exam before completing specialty training.',
    covers: ['Clinical anaesthesia', 'Pharmacology', 'Physiology', 'Intensive care'],
    usualMonths: [3, 9],
  }),
  'gb-primary-frca': health('Royal College of Anaesthetists'),
  'gb-mrcp-uk-part-1': health('Federation of the Royal Colleges of Physicians'),
  'gb-plab-1': health('General Medical Council', { usualMonths: [2, 5, 8, 11] }),
  'us-usmle-step-1': health('NBME and FSMB', {
    usualMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  }),
  'us-nclex-rn': health('NCSBN'),
  'ng-mdcn-assessment': health('Medical and Dental Council of Nigeria'),
  'gb-sqe1': {
    ...NO_DETAILS,
    groupId: 'law',
    groupName: 'Law',
    organisation: 'Solicitors Regulation Authority',
  },
  'gb-mrcs-part-a': health('Royal College of Surgeons of England'),
};

function seed() {
  const exams: CatalogueExam[] = [
    ['gb-final-frca', 'Final FRCA', 'GB', 1284, 20],
    ['gb-primary-frca', 'Primary FRCA', 'GB', 963, 20],
    ['gb-mrcp-uk-part-1', 'MRCP (UK) Part 1', 'GB', 2107, 29],
    ['gb-plab-1', 'PLAB 1', 'GB', 3412, 35],
    ['us-usmle-step-1', 'USMLE Step 1', 'US', 2846, 42],
    ['us-nclex-rn', 'NCLEX-RN', 'US', 1932, 42],
    ['ng-mdcn-assessment', 'MDCN Assessment', 'NG', 742, 49],
    ['gb-sqe1', 'SQE1', 'GB', 0, 0],
    ['gb-mrcs-part-a', 'MRCS Part A', 'GB', 57, 14],
  ].map(([id, name, code, candidates, days], index): CatalogueExam => ({
    id: String(id),
    name: String(name),
    countryCode: String(code),
    countryName: COUNTRIES.find(([c]) => c === code)?.[1] ?? String(code),
    ...(EXAM_DETAILS[String(id)] ?? NO_DETAILS),
    status: index >= 7 ? 'hidden' : 'live',
    candidates: Number(candidates),
    updatedAt: iso(subDays(new Date(), Number(days))),
    updatedBy: EDITOR,
  }));

  const groups = [
    ['health', 'Health'],
    ['tech', 'Tech'],
    ['business-and-finance', 'Business & finance'],
    ['engineering', 'Engineering'],
    ['law', 'Law'],
    ['education', 'Education'],
  ] as const;
  const professions: CatalogueProfession[] = [
    ['Medical doctor', 'health', true, 5912],
    ['Nurse or midwife', 'health', true, 3247],
    ['Pharmacist', 'health', true, 1118],
    ['Software engineer', 'tech', true, 864],
    ['Accountant', 'business-and-finance', true, 655],
    ['Dentist', 'health', false, 296],
    ['Physiotherapist', 'health', false, 174],
    ['Paramedic', 'health', false, 0],
    ['Lawyer or solicitor', 'law', true, 231],
    ['Teacher or lecturer', 'education', false, 143],
  ].map(([name, groupId, popular, candidates], index): CatalogueProfession => ({
    id: slug(String(name)),
    name: String(name),
    groupId: String(groupId),
    groupName: groups.find(([id]) => id === groupId)?.[1] ?? '',
    popular: Boolean(popular),
    status: index === 7 ? 'hidden' : 'live',
    candidates: Number(candidates),
    updatedAt: iso(subDays(new Date(), index + 3)),
  }));

  const levels: EducationLevel[] = [
    ['Secondary school', 'Secondary school', 'GCSE, WASSCE or equivalent', 214],
    ['A level or high school diploma', 'A level', null, 388],
    ['Diploma or certificate', 'Diploma', null, 506],
    ['Bachelor’s degree', 'Bachelor’s degree', null, 3920],
    ['Postgraduate degree (Master’s or equivalent)', 'Postgraduate degree', null, 4105],
    ['Doctorate', 'Doctorate', 'PhD, MD, DPhil', 1032],
    ['Professional qualification', 'Professional qualification', 'ACCA, Bar, chartered', 1187],
  ].map(([name, shortName, hint, candidates], index): EducationLevel => ({
    id: slug(String(shortName)),
    name: String(name),
    shortName: String(shortName),
    hint: hint === null ? null : String(hint),
    position: index + 1,
    status: 'live',
    candidates: Number(candidates),
  }));

  const languages: CatalogueLanguage[] = [
    ['en', 'English', 9318, 1204],
    ['fr', 'French', 211, 806],
    ['es', 'Spanish', 164, 512],
    ['ar', 'Arabic', 298, 377],
    ['hi', 'Hindi', 402, 688],
    ['ur', 'Urdu', 236, 301],
    ['yo', 'Yoruba', 188, 1142],
    ['ig', 'Igbo', 121, 734],
    ['ha', 'Hausa', 96, 410],
  ].map(([code, name, main, other]): CatalogueLanguage => ({
    code: String(code),
    name: String(name),
    status: 'live',
    mainCandidates: Number(main),
    otherCandidates: Number(other),
  }));

  const regions: CatalogueRegion[] = [
    ['London', 1920],
    ['South East', 612],
    ['East of England', 298],
    ['North West', 544],
    ['Scotland', 431],
    ['Wales', 206],
    ['Northern Ireland', 171],
    ['South West', 0],
  ].map(([name, candidates]): CatalogueRegion => ({
    id: `reg_${slug(String(name))}`,
    slug: slug(String(name)),
    countryCode: 'GB',
    name: String(name),
    timezones: [{ id: 'Europe/London', name: 'UK time' }],
    status: 'live',
    candidates: Number(candidates),
  }));

  const now = new Date();
  const request = (
    id: string,
    type: CatalogueRequest['type'],
    name: string,
    countryCode: string | null,
    askedCount: number,
    firstDays: number,
    lastHours: number,
    resolved: Partial<CatalogueRequest> = {},
  ): CatalogueRequest => ({
    id,
    type,
    name,
    countryCode,
    countryName: countryCode ? (COUNTRIES.find(([c]) => c === countryCode)?.[1] ?? null) : null,
    status: 'waiting',
    askedCount,
    firstAskedAt: iso(subDays(now, firstDays)),
    lastAskedAt: iso(subHours(now, lastHours)),
    resolvedAt: null,
    resolvedBy: null,
    resultId: null,
    resultName: null,
    declineReason: null,
    declineMessage: null,
    details: [],
    ...(type === 'exam'
      ? { groupId: 'health', groupName: 'Health' }
      : { groupId: null, groupName: null }),
    ...resolved,
  });
  const requests: CatalogueRequest[] = [
    request('req_1', 'exam', 'MRCEM Primary', 'GB', 12, 14, 2, {
      details: ['Royal College of Emergency Medicine'],
    }),
    request('req_2', 'profession', 'Radiographer', null, 8, 12, 20),
    request('req_3', 'exam', 'FCPS Part 1', 'PK', 7, 13, 50),
    request('req_4', 'profession', 'Occupational therapist', null, 5, 11, 74),
    request('req_5', 'exam', 'CFA Level I', 'US', 4, 10, 120),
    request('req_6', 'profession', 'Midwife', null, 2, 10, 240),
    request('req_7', 'exam', 'PLAB 2', 'GB', 31, 20, 30, {
      status: 'added',
      resolvedAt: iso(subDays(now, 1)),
      resolvedBy: { id: 'adm_2', name: 'Aisha Bello' },
      resultId: 'gb-plab-2',
      resultName: 'PLAB 2',
    }),
    request('req_8', 'profession', 'Nurse', null, 6, 18, 100, {
      status: 'matched',
      resolvedAt: iso(subDays(now, 6)),
      resolvedBy: { id: 'adm_2', name: 'Aisha Bello' },
      resultId: 'nurse-or-midwife',
      resultName: 'Nurse or midwife',
    }),
    request('req_9', 'exam', 'Driving theory test', 'GB', 1, 9, 200, {
      status: 'declined',
      resolvedAt: iso(subDays(now, 5)),
      resolvedBy: { id: 'adm_2', name: 'Aisha Bello' },
      declineReason: 'not-supported',
    }),
  ];

  return {
    exams,
    professions,
    groups: groups.map(([id, name]): { id: string; name: string } => ({ id, name })),
    levels,
    languages,
    regions,
    requests,
    hidden: new Set<string>(),
  };
}

type State = ReturnType<typeof seed>;

function countryList(state: State): CatalogueCountry[] {
  return COUNTRIES.map(([code, name, regionKind, timezones]) => ({
    code,
    name,
    hidden: state.hidden.has(code),
    regionKind,
    regions: state.regions.filter((region) => region.countryCode === code).length,
    timezones,
    exams: state.exams.filter((exam) => exam.countryCode === code && exam.status === 'live').length,
    candidates: state.exams
      .filter((exam) => exam.countryCode === code)
      .reduce((sum, exam) => sum + exam.candidates, 0),
  }));
}

function groupList(state: State): ProfessionGroup[] {
  return state.groups.map((group) => {
    const members = state.professions.filter((profession) => profession.groupId === group.id);
    return {
      ...group,
      professions: members.length,
      exams: state.exams.filter((exam) => exam.groupId === group.id).length,
      professionNames: members.slice(0, 3).map((profession) => profession.name),
      candidates: members.reduce((sum, profession) => sum + profession.candidates, 0),
    };
  });
}

function find<T>(items: ReadonlyArray<T>, match: (item: T) => boolean, what: string): T {
  const item = items.find(match);
  return item ?? notFound(what);
}

function replace<T>(items: T[], next: T, match: (item: T) => boolean): T {
  const index = items.findIndex(match);
  items.splice(index, 1, next);
  return next;
}

export function createMockCatalogueApi(): CatalogueApi {
  const state = seed();
  const countryName = (code: string) =>
    COUNTRIES.find(([c]) => c === code)?.[1] ?? notFound('country');
  const groupName = (id: string) => find(state.groups, (g) => g.id === id, 'group').name;
  const stamp = () => ({ updatedAt: iso(new Date()), updatedBy: EDITOR });
  /** The details given (left out: unchanged), as the backend applies them. */
  const withDetails = (current: ExamDetails, input: ExamDetailsInput): ExamDetails => {
    const groupId = input.groupId === undefined ? current.groupId : input.groupId || null;
    return {
      groupId,
      groupName: groupId ? groupName(groupId) : null,
      organisation: input.organisation ?? current.organisation,
      summary: input.summary ?? current.summary,
      about: input.about ?? current.about,
      covers: input.covers ? [...input.covers] : current.covers,
      usualMonths: input.usualMonths
        ? [...input.usualMonths].sort((a, b) => a - b)
        : current.usualMonths,
    };
  };

  const api: CatalogueApi = {
    async listExams() {
      await wait();
      return [...state.exams];
    },
    async createExam({ name, countryCode, live = true, ...details }) {
      await wait();
      if (
        state.exams.some(
          (e) => e.countryCode === countryCode && e.name.toLowerCase() === name.toLowerCase(),
        )
      )
        duplicate('name', `${name} is already in the list for ${countryName(countryCode)}.`);
      const exam: CatalogueExam = {
        id: `${countryCode.toLowerCase()}-${slug(name)}`,
        name,
        countryCode,
        countryName: countryName(countryCode),
        ...withDetails(NO_DETAILS, details),
        status: live ? 'live' : 'hidden',
        candidates: 0,
        ...stamp(),
      };
      state.exams.unshift(exam);
      return exam;
    },
    async updateExam(id, input) {
      await wait();
      const exam = find(state.exams, (e) => e.id === id, 'exam');
      const { name, countryCode, ...details } = input;
      const code = countryCode ?? exam.countryCode;
      return replace(
        state.exams,
        {
          ...exam,
          ...withDetails(exam, details),
          name: name ?? exam.name,
          countryCode: code,
          countryName: countryName(code),
          ...stamp(),
        },
        (e) => e.id === id,
      );
    },
    async setExamLive(id, live) {
      await wait();
      const exam = find(state.exams, (e) => e.id === id, 'exam');
      return replace(
        state.exams,
        { ...exam, status: live ? 'live' : 'hidden', ...stamp() },
        (e) => e.id === id,
      );
    },
    async deleteExam(id) {
      await wait();
      const exam = find(state.exams, (e) => e.id === id, 'exam');
      if (exam.candidates > 0)
        inUse(`${exam.candidates} candidates have chosen ${exam.name}. Hide it instead.`, {
          candidates: exam.candidates,
        });
      state.exams = state.exams.filter((e) => e.id !== id);
    },

    async listProfessions() {
      await wait();
      return [...state.professions];
    },
    async createProfession({ name, groupId, popular = false }) {
      await wait();
      if (state.professions.some((p) => p.name.toLowerCase() === name.toLowerCase()))
        duplicate('name', `${name} is already in the list.`);
      const profession: CatalogueProfession = {
        id: slug(name),
        name,
        groupId,
        groupName: groupName(groupId),
        popular,
        status: 'live',
        candidates: 0,
        updatedAt: iso(new Date()),
      };
      state.professions.push(profession);
      return profession;
    },
    async updateProfession(id, input) {
      await wait();
      const p = find(state.professions, (item) => item.id === id, 'profession');
      const groupId = input.groupId ?? p.groupId;
      return replace(
        state.professions,
        { ...p, ...input, groupName: groupName(groupId), updatedAt: iso(new Date()) },
        (item) => item.id === id,
      );
    },
    async setProfessionLive(id, live) {
      await wait();
      const p = find(state.professions, (item) => item.id === id, 'profession');
      return replace(
        state.professions,
        { ...p, status: live ? 'live' : 'hidden' },
        (item) => item.id === id,
      );
    },
    async deleteProfession(id) {
      await wait();
      const p = find(state.professions, (item) => item.id === id, 'profession');
      if (p.candidates > 0)
        inUse(`${p.candidates} candidates have ${p.name}. Hide it instead.`, {
          candidates: p.candidates,
        });
      state.professions = state.professions.filter((item) => item.id !== id);
    },

    async listLevels() {
      await wait();
      return [...state.levels];
    },
    async createLevel({ name, shortName, hint = null }) {
      await wait();
      if (state.levels.some((l) => l.name.toLowerCase() === name.toLowerCase()))
        duplicate('name', `${name} is already a level.`);
      const level: EducationLevel = {
        id: slug(shortName),
        name,
        shortName,
        hint: hint || null,
        position: state.levels.length + 1,
        status: 'live',
        candidates: 0,
      };
      state.levels.push(level);
      return level;
    },
    async updateLevel(id, input) {
      await wait();
      const level = find(state.levels, (l) => l.id === id, 'level');
      return replace(
        state.levels,
        { ...level, ...input, hint: input.hint === undefined ? level.hint : input.hint || null },
        (l) => l.id === id,
      );
    },
    async reorderLevels(ids) {
      await wait();
      state.levels = ids.map((id, index) => ({
        ...find(state.levels, (l) => l.id === id, 'level'),
        position: index + 1,
      }));
      return [...state.levels];
    },
    async deleteLevel(id) {
      await wait();
      const level = find(state.levels, (l) => l.id === id, 'level');
      if (level.candidates > 0)
        inUse(`${level.candidates} candidates have ${level.name}. Rename it instead.`, {
          candidates: level.candidates,
        });
      state.levels = state.levels
        .filter((l) => l.id !== id)
        .map((l, index) => ({ ...l, position: index + 1 }));
    },

    async listGroups() {
      await wait();
      return groupList(state);
    },
    async createGroup(name) {
      await wait();
      if (state.groups.some((g) => g.name.toLowerCase() === name.toLowerCase()))
        duplicate('name', `${name} is already a group.`);
      state.groups.push({ id: slug(name), name });
      return find(groupList(state), (g) => g.id === slug(name), 'group');
    },
    async renameGroup(id, name) {
      await wait();
      find(state.groups, (g) => g.id === id, 'group');
      state.groups = state.groups.map((g) => (g.id === id ? { ...g, name } : g));
      state.professions = state.professions.map((p) =>
        p.groupId === id ? { ...p, groupName: name } : p,
      );
      state.exams = state.exams.map((e) => (e.groupId === id ? { ...e, groupName: name } : e));
      return find(groupList(state), (g) => g.id === id, 'group');
    },
    async deleteGroup(id) {
      await wait();
      const group = find(groupList(state), (g) => g.id === id, 'group');
      if (group.professions > 0)
        inUse(
          `${group.name} has ${group.professions} professions. Move them to another group first.`,
          { professions: group.professions },
        );
      if (group.exams > 0)
        inUse(
          `${group.name} is the category of ${group.exams} exams. Give them another category first.`,
          { exams: group.exams },
        );
      state.groups = state.groups.filter((g) => g.id !== id);
    },

    async listLanguages() {
      await wait();
      return [...state.languages];
    },
    async createLanguage({ code, name }) {
      await wait();
      if (state.languages.some((l) => l.code === code))
        duplicate('code', `The code “${code}” is already used.`);
      const language: CatalogueLanguage = {
        code,
        name,
        status: 'live',
        mainCandidates: 0,
        otherCandidates: 0,
      };
      state.languages.push(language);
      return language;
    },
    async renameLanguage(code, name) {
      await wait();
      const language = find(state.languages, (l) => l.code === code, 'language');
      return replace(state.languages, { ...language, name }, (l) => l.code === code);
    },
    async setLanguageLive(code, live) {
      await wait();
      const language = find(state.languages, (l) => l.code === code, 'language');
      return replace(
        state.languages,
        { ...language, status: live ? 'live' : 'hidden' },
        (l) => l.code === code,
      );
    },

    async listCountries() {
      await wait();
      return countryList(state);
    },
    async setCountryHidden(code, hidden) {
      await wait();
      if (hidden) state.hidden.add(code);
      else state.hidden.delete(code);
      return find(countryList(state), (c) => c.code === code, 'country');
    },
    async listRegions(code) {
      await wait();
      return state.regions.filter((region) => region.countryCode === code);
    },
    async createRegion(code, { name, timezones }) {
      await wait();
      if (
        state.regions.some(
          (r) => r.countryCode === code && r.name.toLowerCase() === name.toLowerCase(),
        )
      )
        duplicate('name', `${name} is already a region in ${countryName(code)}.`);
      const region: CatalogueRegion = {
        id: `reg_${code}_${slug(name)}`,
        slug: slug(name),
        countryCode: code,
        name,
        timezones: timezones.map((zone) => ({ id: zone.id, name: zone.name || name })),
        status: 'live',
        candidates: 0,
      };
      state.regions.push(region);
      return region;
    },
    async updateRegion(id, input) {
      await wait();
      const region = find(state.regions, (r) => r.id === id, 'region');
      const next: CatalogueRegion = {
        ...region,
        name: input.name ?? region.name,
        timezones:
          input.timezones?.map((zone) => ({
            id: zone.id,
            name: zone.name || (input.name ?? region.name),
          })) ?? region.timezones,
      };
      return replace(state.regions, next, (r) => r.id === id);
    },
    async deleteRegion(id) {
      await wait();
      const region = find(state.regions, (r) => r.id === id, 'region');
      if (region.candidates > 0)
        inUse(`${region.candidates} candidates live in ${region.name}.`, {
          candidates: region.candidates,
        });
      state.regions = state.regions.filter((r) => r.id !== id);
    },

    async listRequests(status) {
      await wait();
      return state.requests.filter((r) =>
        status === 'added' ? r.status === 'added' || r.status === 'matched' : r.status === status,
      );
    },
    async requestCounts() {
      await wait();
      const waiting = state.requests.filter((r) => r.status === 'waiting');
      const oldest = waiting.map((r) => r.firstAskedAt).sort()[0] ?? null;
      return {
        waiting: waiting.length,
        added: state.requests.filter((r) => r.status === 'added' || r.status === 'matched').length,
        declined: state.requests.filter((r) => r.status === 'declined').length,
        candidatesWaiting: waiting.reduce((sum, r) => sum + r.askedCount, 0),
        oldestWaitingAt: oldest,
      };
    },
    async addRequest(id, input) {
      const request = waitingRequest(id);
      const item =
        request.type === 'exam'
          ? await api.createExam({
              name: input.name,
              countryCode: input.countryCode ?? request.countryCode ?? 'GB',
              groupId: input.groupId !== undefined ? input.groupId : request.groupId,
            })
          : await api.createProfession({ name: input.name, groupId: input.groupId ?? 'health' });
      return resolve(request, { status: 'added', resultId: item.id, resultName: item.name });
    },
    async matchRequest(id, { itemId }) {
      await wait();
      const request = waitingRequest(id);
      const items: ReadonlyArray<{ id: string; name: string }> =
        request.type === 'exam' ? state.exams : state.professions;
      const item = find(items, (i) => i.id === itemId, request.type);
      return resolve(request, { status: 'matched', resultId: item.id, resultName: item.name });
    },
    async declineRequest(id, { reason, message }) {
      await wait();
      return resolve(waitingRequest(id), {
        status: 'declined',
        declineReason: reason,
        declineMessage: message ?? null,
      });
    },
  };

  function waitingRequest(id: string): CatalogueRequest {
    const request = find(state.requests, (r) => r.id === id, 'request');
    if (request.status !== 'waiting')
      fail(409, CODES.alreadyResolved, 'This request was already dealt with.', {
        meta: { status: request.status },
      });
    return request;
  }

  function resolve(request: CatalogueRequest, change: Partial<CatalogueRequest>): CatalogueRequest {
    const next = { ...request, ...change, resolvedAt: iso(new Date()), resolvedBy: EDITOR };
    return replace(state.requests, next, (r) => r.id === request.id);
  }

  return api;
}
