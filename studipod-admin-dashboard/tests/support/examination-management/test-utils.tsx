import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { vi } from 'vitest';

import { useSessionStore } from '@/features/authentication/session/session-store';

import type {
  CatalogueApi,
  CatalogueCountry,
  CatalogueExam,
  CatalogueLanguage,
  CatalogueProfession,
  CatalogueRegion,
  CatalogueRequest,
  EducationLevel,
  ProfessionGroup,
} from '@/features/examination-management/api/contract';

export function renderWithQueries(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

/** Signs in an administrator with the given permissions. */
export function signInWith(permissions: string[]) {
  useSessionStore.setState({
    status: 'authenticated',
    administrator: {
      id: 'adm_1',
      email: 'daniel.ubani@studipod.com',
      firstName: 'Daniel',
      lastName: 'Ubani',
      roles: ['content-admin'],
      permissions,
    },
  });
}

/** Every CatalogueApi method as a mock. */
export function createApiMock(): {
  [K in keyof CatalogueApi]: ReturnType<typeof vi.fn<CatalogueApi[K]>>;
} {
  return {
    listExams: vi.fn(),
    createExam: vi.fn(),
    updateExam: vi.fn(),
    setExamLive: vi.fn(),
    deleteExam: vi.fn(),
    listProfessions: vi.fn(),
    createProfession: vi.fn(),
    updateProfession: vi.fn(),
    setProfessionLive: vi.fn(),
    deleteProfession: vi.fn(),
    listLevels: vi.fn(),
    createLevel: vi.fn(),
    updateLevel: vi.fn(),
    reorderLevels: vi.fn(),
    deleteLevel: vi.fn(),
    listGroups: vi.fn(),
    createGroup: vi.fn(),
    renameGroup: vi.fn(),
    deleteGroup: vi.fn(),
    listLanguages: vi.fn(),
    createLanguage: vi.fn(),
    renameLanguage: vi.fn(),
    setLanguageLive: vi.fn(),
    listCountries: vi.fn(),
    setCountryHidden: vi.fn(),
    listRegions: vi.fn(),
    createRegion: vi.fn(),
    updateRegion: vi.fn(),
    deleteRegion: vi.fn(),
    listRequests: vi.fn(),
    requestCounts: vi.fn(),
    addRequest: vi.fn(),
    matchRequest: vi.fn(),
    declineRequest: vi.fn(),
  };
}

const UPDATED = '2026-11-12T10:00:00.000Z';

export function buildExam(overrides: Partial<CatalogueExam> = {}): CatalogueExam {
  return {
    id: 'gb-final-frca',
    name: 'Final FRCA',
    countryCode: 'GB',
    countryName: 'United Kingdom',
    groupId: 'health',
    groupName: 'Health',
    organisation: 'Royal College of Anaesthetists',
    summary: 'The final anaesthesia exam: written papers and structured oral exams.',
    about: 'The last Royal College of Anaesthetists exam before completing specialty training.',
    covers: ['Clinical anaesthesia', 'Pharmacology'],
    usualMonths: [3, 9],
    status: 'live',
    candidates: 1284,
    updatedAt: UPDATED,
    updatedBy: { id: 'adm_1', name: 'Daniel Ubani' },
    ...overrides,
  };
}

export const EXAMS: CatalogueExam[] = [
  buildExam(),
  buildExam({ id: 'gb-primary-frca', name: 'Primary FRCA', candidates: 963 }),
  buildExam({
    id: 'us-nclex-rn',
    name: 'NCLEX-RN',
    countryCode: 'US',
    countryName: 'United States',
    candidates: 1932,
  }),
  buildExam({ id: 'gb-sqe1', name: 'SQE1', status: 'hidden', candidates: 0 }),
];

export function buildCountry(overrides: Partial<CatalogueCountry> = {}): CatalogueCountry {
  return {
    code: 'GB',
    name: 'United Kingdom',
    hidden: false,
    regionKind: 'region',
    regions: 2,
    timezones: ['Europe/London'],
    exams: 3,
    candidates: 4812,
    ...overrides,
  };
}

export const COUNTRIES: CatalogueCountry[] = [
  buildCountry(),
  buildCountry({
    code: 'US',
    name: 'United States',
    regionKind: 'state',
    regions: 16,
    timezones: ['America/New_York', 'America/Chicago'],
  }),
  buildCountry({
    code: 'FR',
    name: 'France',
    regions: 0,
    timezones: ['Europe/Paris'],
    exams: 0,
    candidates: 41,
  }),
];

export const GROUPS: ProfessionGroup[] = [
  {
    id: 'health',
    name: 'Health',
    professions: 2,
    exams: 3,
    professionNames: ['Medical doctor', 'Dentist'],
    candidates: 6208,
  },
  { id: 'tech', name: 'Tech', professions: 0, exams: 0, professionNames: [], candidates: 0 },
];

export function buildProfession(overrides: Partial<CatalogueProfession> = {}): CatalogueProfession {
  return {
    id: 'medical-doctor',
    name: 'Medical doctor',
    groupId: 'health',
    groupName: 'Health',
    popular: true,
    status: 'live',
    candidates: 5912,
    updatedAt: UPDATED,
    ...overrides,
  };
}

export const PROFESSIONS: CatalogueProfession[] = [
  buildProfession(),
  buildProfession({ id: 'dentist', name: 'Dentist', popular: false, candidates: 296 }),
];

export const LEVELS: EducationLevel[] = [
  {
    id: 'secondary',
    name: 'Secondary school',
    shortName: 'Secondary school',
    hint: 'GCSE, WASSCE or equivalent',
    position: 1,
    status: 'live',
    candidates: 214,
  },
  {
    id: 'a-level',
    name: 'A level or high school diploma',
    shortName: 'A level',
    hint: null,
    position: 2,
    status: 'live',
    candidates: 388,
  },
  {
    id: 'doctorate',
    name: 'Doctorate',
    shortName: 'Doctorate',
    hint: null,
    position: 3,
    status: 'live',
    candidates: 0,
  },
];

export const LANGUAGES: CatalogueLanguage[] = [
  { code: 'en', name: 'English', status: 'live', mainCandidates: 9318, otherCandidates: 1204 },
  { code: 'ur', name: 'Urdu', status: 'live', mainCandidates: 236, otherCandidates: 301 },
];

export const REGIONS: CatalogueRegion[] = [
  {
    id: 'reg_london',
    slug: 'london',
    countryCode: 'GB',
    name: 'London',
    timezones: [{ id: 'Europe/London', name: 'UK time' }],
    status: 'live',
    candidates: 1920,
  },
  {
    id: 'reg_wales',
    slug: 'wales',
    countryCode: 'GB',
    name: 'Wales',
    timezones: [{ id: 'Europe/London', name: 'Wales' }],
    status: 'live',
    candidates: 0,
  },
];

export function buildRequest(overrides: Partial<CatalogueRequest> = {}): CatalogueRequest {
  return {
    id: 'req_1',
    type: 'exam',
    name: 'MRCEM Primary',
    countryCode: 'GB',
    countryName: 'United Kingdom',
    groupId: 'health',
    groupName: 'Health',
    status: 'waiting',
    askedCount: 12,
    firstAskedAt: '2026-11-18T09:00:00.000Z',
    lastAskedAt: '2026-11-30T09:14:00.000Z',
    resolvedAt: null,
    resolvedBy: null,
    resultId: null,
    resultName: null,
    declineReason: null,
    declineMessage: null,
    details: [],
    ...overrides,
  };
}

export const REQUEST_COUNTS = {
  waiting: 2,
  added: 1,
  declined: 0,
  candidatesWaiting: 16,
  oldestWaitingAt: '2026-11-18T09:00:00.000Z',
};
