import { Injectable } from '@nestjs/common';
import {
  ALL_PROFESSIONS,
  COUNTRY_CODES,
  COUNTRY_SHORT_NAMES,
  EDUCATION_LEVELS,
  EXAMS,
  LANGUAGES,
  POPULAR_PROFESSIONS,
  REGION_CATALOGUES,
} from './catalogue.data';
import type {
  CatalogueItem,
  Country,
  Exam,
  Language,
  Region,
  RegionCatalogue,
} from './catalogue.types';
import { COUNTRY_TIMEZONES } from './country-timezones';

const COUNTRY_SET: ReadonlySet<string> = new Set(COUNTRY_CODES);
const regionNames = new Intl.DisplayNames(['en-GB'], { type: 'region' });

/** The region id used when a country has no detailed region list. */
export const WHOLE_COUNTRY_REGION = 'all';

/** Reference lists for onboarding, with the lookups used to validate answers. */
@Injectable()
export class CatalogueService {
  private readonly countries: readonly Country[] = COUNTRY_CODES.map((code) => ({
    code,
    name: countryName(code),
    shortName: COUNTRY_SHORT_NAMES[code] ?? code,
  })).sort((a, b) => a.name.localeCompare(b.name, 'en-GB'));

  listCountries(): readonly Country[] {
    return this.countries;
  }

  isCountry(code: string): boolean {
    return COUNTRY_SET.has(code);
  }

  countryName(code: string): string {
    return countryName(code);
  }

  /** Detailed regions where StudiPod has them; otherwise the whole country as one region. */
  regionsOf(country: string): RegionCatalogue | null {
    if (!COUNTRY_SET.has(country)) return null;
    const detailed = REGION_CATALOGUES[country];
    if (detailed) return detailed;
    const zones = COUNTRY_TIMEZONES[country] ?? 'UTC';
    const timezones =
      typeof zones === 'string'
        ? [{ id: zones, name: countryName(country) }]
        : zones.map(([id, name]) => ({ id, name }));
    return {
      kind: 'region',
      regions: [{ id: WHOLE_COUNTRY_REGION, name: countryName(country), timezones }],
    };
  }

  region(country: string, regionId: string): Region | null {
    return this.regionsOf(country)?.regions.find((region) => region.id === regionId) ?? null;
  }

  /** Popular professions for an empty query; otherwise a case-insensitive search. */
  searchProfessions(query: string): readonly CatalogueItem[] {
    const needle = query.trim().toLocaleLowerCase('en-GB');
    if (!needle) return POPULAR_PROFESSIONS;
    return ALL_PROFESSIONS.filter((item) => item.label.toLocaleLowerCase('en-GB').includes(needle));
  }

  profession(id: string): CatalogueItem | null {
    return ALL_PROFESSIONS.find((item) => item.id === id) ?? null;
  }

  listEducationLevels(): readonly CatalogueItem[] {
    return EDUCATION_LEVELS;
  }

  educationLevel(id: string): CatalogueItem | null {
    return EDUCATION_LEVELS.find((item) => item.id === id) ?? null;
  }

  listExams(countries: readonly string[]): readonly Exam[] {
    return EXAMS.filter((exam) => countries.includes(exam.country));
  }

  exam(id: string): Exam | null {
    return EXAMS.find((item) => item.id === id) ?? null;
  }

  listLanguages(): readonly Language[] {
    return LANGUAGES;
  }

  language(code: string): Language | null {
    return LANGUAGES.find((item) => item.code === code) ?? null;
  }
}

function countryName(code: string): string {
  return regionNames.of(code) ?? code;
}
