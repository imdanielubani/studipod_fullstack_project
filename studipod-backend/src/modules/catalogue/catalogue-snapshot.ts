import type {
  CatalogueItem,
  Country,
  Exam,
  Language,
  Profession,
  ProfessionCategory,
  Region,
  RegionCatalogue,
} from './catalogue.types';
import {
  COUNTRY_CODES,
  COUNTRY_SHORT_NAMES,
  countryName,
  countryTimezones,
  isKnownCountry,
} from './countries';

/** The region id used when a country has no regions in the catalogue. */
export const WHOLE_COUNTRY_REGION = 'all';

export interface SnapshotExam {
  readonly id: string;
  readonly name: string;
  readonly countryCode: string;
  /** Category (profession group) in the Exam directory; null lists it under "All" only. */
  readonly groupId: string | null;
  readonly organisation: string;
  readonly summary: string;
  readonly about: string;
  readonly covers: readonly string[];
  /** 1-12, ascending. */
  readonly usualMonths: readonly number[];
  readonly live: boolean;
  readonly sortOrder: number;
}
export interface SnapshotProfession {
  readonly id: string;
  readonly name: string;
  readonly groupId: string;
  readonly popular: boolean;
  readonly live: boolean;
  readonly sortOrder: number;
}
export interface SnapshotGroup {
  readonly id: string;
  readonly name: string;
  readonly sortOrder: number;
}
export interface SnapshotLevel {
  readonly id: string;
  readonly name: string;
  readonly shortName: string;
  readonly hint: string | null;
  readonly live: boolean;
  readonly sortOrder: number;
}
export interface SnapshotLanguage {
  readonly code: string;
  readonly name: string;
  readonly live: boolean;
  readonly sortOrder: number;
}
export interface SnapshotRegion {
  readonly id: string;
  readonly slug: string;
  readonly countryCode: string;
  readonly name: string;
  readonly timezones: readonly { id: string; name: string }[];
  readonly live: boolean;
  readonly sortOrder: number;
}
export interface SnapshotCountrySetting {
  readonly code: string;
  readonly hidden: boolean;
  readonly regionKind: 'region' | 'state';
}

export interface SnapshotData {
  readonly exams: readonly SnapshotExam[];
  readonly professions: readonly SnapshotProfession[];
  readonly groups: readonly SnapshotGroup[];
  readonly levels: readonly SnapshotLevel[];
  readonly languages: readonly SnapshotLanguage[];
  readonly regions: readonly SnapshotRegion[];
  readonly countries: readonly SnapshotCountrySetting[];
}

const bySort = <T extends { sortOrder: number }>(a: T, b: T): number => a.sortOrder - b.sortOrder;
const byPopularThenSort = (a: SnapshotProfession, b: SnapshotProfession): number =>
  Number(b.popular) - Number(a.popular) || a.sortOrder - b.sortOrder;

/**
 * An in-memory view of the catalogue with synchronous lookups. Lookups include hidden
 * items (so saved answers still show their names); candidate lists and new choices use
 * live items only.
 */
export class CatalogueSnapshot {
  private readonly exams = new Map<string, SnapshotExam>();
  private readonly professions = new Map<string, SnapshotProfession>();
  private readonly groups = new Map<string, SnapshotGroup>();
  private readonly levels = new Map<string, SnapshotLevel>();
  private readonly languages = new Map<string, SnapshotLanguage>();
  private readonly regionsByCountry = new Map<string, SnapshotRegion[]>();
  private readonly settings = new Map<string, SnapshotCountrySetting>();

  constructor(readonly data: SnapshotData) {
    data.exams.forEach((e) => this.exams.set(e.id, e));
    data.professions.forEach((p) => this.professions.set(p.id, p));
    data.groups.forEach((g) => this.groups.set(g.id, g));
    data.levels.forEach((l) => this.levels.set(l.id, l));
    data.languages.forEach((l) => this.languages.set(l.code, l));
    data.countries.forEach((c) => this.settings.set(c.code, c));
    for (const r of [...data.regions].sort(bySort)) {
      const list = this.regionsByCountry.get(r.countryCode) ?? [];
      list.push(r);
      this.regionsByCountry.set(r.countryCode, list);
    }
  }

  // ---- countries and regions
  /** A known country that candidates can choose (not hidden). */
  isCountry(code: string): boolean {
    return isKnownCountry(code) && !this.settings.get(code)?.hidden;
  }

  isKnownCountry(code: string): boolean {
    return isKnownCountry(code);
  }

  countryName(code: string): string {
    return countryName(code);
  }

  regionKind(code: string): 'region' | 'state' {
    return this.settings.get(code)?.regionKind ?? 'region';
  }

  isCountryHidden(code: string): boolean {
    return !!this.settings.get(code)?.hidden;
  }

  /** Every region row of a country, live and hidden, in order. */
  regionRows(code: string): readonly SnapshotRegion[] {
    return this.regionsByCountry.get(code) ?? [];
  }

  /** What candidates see: live regions, or the whole country as one region. */
  regionsOf(code: string): RegionCatalogue | null {
    if (!isKnownCountry(code)) return null;
    const live = this.regionRows(code).filter((r) => r.live);
    if (live.length > 0) {
      return {
        kind: this.regionKind(code),
        regions: live.map((r) => ({ id: r.slug, name: r.name, timezones: r.timezones })),
      };
    }
    return { kind: 'region', regions: [this.wholeCountry(code)] };
  }

  /** A region by its slug, including hidden ones; the whole-country region when the country has none live. */
  region(code: string, regionId: string): (Region & { live: boolean }) | null {
    const row = this.regionRows(code).find((r) => r.slug === regionId);
    if (row) return { id: row.slug, name: row.name, timezones: row.timezones, live: row.live };
    if (
      regionId === WHOLE_COUNTRY_REGION &&
      isKnownCountry(code) &&
      !this.regionRows(code).some((r) => r.live)
    ) {
      return { ...this.wholeCountry(code), live: true };
    }
    return null;
  }

  private wholeCountry(code: string): Region {
    return { id: WHOLE_COUNTRY_REGION, name: countryName(code), timezones: countryTimezones(code) };
  }

  listCountries(): readonly Country[] {
    return COUNTRY_CODES.filter((code) => this.isCountry(code))
      .map((code) => ({
        code,
        name: countryName(code),
        shortName: COUNTRY_SHORT_NAMES[code] ?? code,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'en-GB'));
  }

  // ---- professions
  profession(id: string): (CatalogueItem & { live: boolean }) | null {
    const p = this.professions.get(id);
    return p
      ? { id: p.id, label: p.name, meta: this.groups.get(p.groupId)?.name, live: p.live }
      : null;
  }

  /** A profession with its category, live or hidden (a saved answer still shows). */
  professionWithCategory(id: string): Profession | null {
    const p = this.professions.get(id);
    return p ? { id: p.id, label: p.name, categoryId: p.groupId } : null;
  }

  /** Categories in their order, leaving out any without a live profession to choose. */
  listProfessionCategories(): readonly ProfessionCategory[] {
    const inUse = new Set(
      [...this.professions.values()].filter((p) => p.live).map((p) => p.groupId),
    );
    return [...this.groups.values()]
      .filter((g) => inUse.has(g.id))
      .sort(bySort)
      .map((g) => ({ id: g.id, label: g.name }));
  }

  hasProfessionCategory(id: string): boolean {
    return this.groups.has(id);
  }

  /** Every category in its order, with or without professions or exams (the directory filter). */
  listCategories(): readonly ProfessionCategory[] {
    return [...this.groups.values()].sort(bySort).map((g) => ({ id: g.id, label: g.name }));
  }

  categoryName(id: string | null): string | null {
    return id ? (this.groups.get(id)?.name ?? null) : null;
  }

  /** The category of a profession, live or hidden; null for an unknown one. */
  categoryOfProfession(professionId: string | null | undefined): string | null {
    return professionId ? (this.professions.get(professionId)?.groupId ?? null) : null;
  }

  /** Every live profession, by name (the admin Users filter). */
  listProfessions(): readonly CatalogueItem[] {
    return [...this.professions.values()]
      .filter((p) => p.live)
      .sort((a, b) => a.name.localeCompare(b.name, 'en-GB'))
      .map((p) => ({ id: p.id, label: p.name }));
  }

  /**
   * Without a category: the popular list, or a search of every profession. With one: every
   * profession in it (popular first), or a search within it.
   */
  searchProfessions(query: string, categoryId?: string): readonly CatalogueItem[] {
    const live = [...this.professions.values()]
      .filter((p) => p.live && (categoryId === undefined || p.groupId === categoryId))
      .sort(categoryId === undefined ? bySort : byPopularThenSort);
    const needle = query.trim().toLocaleLowerCase('en-GB');
    let list = live;
    if (needle) list = live.filter((p) => p.name.toLocaleLowerCase('en-GB').includes(needle));
    else if (categoryId === undefined) list = live.filter((p) => p.popular);
    return list.map((p) => ({ id: p.id, label: p.name, meta: this.groups.get(p.groupId)?.name }));
  }

  // ---- education levels
  educationLevel(id: string): (CatalogueItem & { live: boolean }) | null {
    const l = this.levels.get(id);
    return l ? { ...this.levelItem(l), live: l.live } : null;
  }

  listEducationLevels(): readonly CatalogueItem[] {
    return [...this.levels.values()]
      .filter((l) => l.live)
      .sort(bySort)
      .map((l) => this.levelItem(l));
  }

  private levelItem(l: SnapshotLevel): CatalogueItem {
    return {
      id: l.id,
      label: l.name,
      shortLabel: l.shortName,
      ...(l.hint ? { meta: l.hint } : {}),
    };
  }

  // ---- exams
  exam(id: string): (Exam & { live: boolean }) | null {
    const e = this.exams.get(id);
    return e ? { id: e.id, name: e.name, country: e.countryCode, live: e.live } : null;
  }

  /** The exam's category (Exam directory), live or hidden; null for none or an unknown exam. */
  examCategory(examId: string): { id: string; name: string } | null {
    const groupId = this.exams.get(examId)?.groupId;
    const group = groupId ? this.groups.get(groupId) : undefined;
    return group ? { id: group.id, name: group.name } : null;
  }

  /**
   * Exams in the same categories as the given ones, live or hidden (saved answers can hold
   * hidden exams), without the given ones: who else matching may pair them with.
   */
  relatedExamIds(examIds: readonly string[]): string[] {
    const given = new Set(examIds);
    const groups = new Set(
      examIds.map((id) => this.exams.get(id)?.groupId).filter((id): id is string => !!id),
    );
    if (groups.size === 0) return [];
    return [...this.exams.values()]
      .filter((e) => e.groupId !== null && groups.has(e.groupId) && !given.has(e.id))
      .map((e) => e.id);
  }

  /** An exam with its directory details, live or hidden. */
  examDetails(id: string): SnapshotExam | null {
    return this.exams.get(id) ?? null;
  }

  /** What the Exam directory lists: live exams of countries that are shown, in order. */
  listDirectoryExams(): readonly SnapshotExam[] {
    return [...this.exams.values()]
      .filter((e) => e.live && this.isCountry(e.countryCode))
      .sort(bySort);
  }

  listExams(countries: readonly string[]): readonly Exam[] {
    return [...this.exams.values()]
      .filter((e) => e.live && countries.includes(e.countryCode) && this.isCountry(e.countryCode))
      .sort(bySort)
      .map((e) => ({ id: e.id, name: e.name, country: e.countryCode }));
  }

  // ---- languages
  language(code: string): (Language & { live: boolean }) | null {
    const l = this.languages.get(code);
    return l ? { code: l.code, name: l.name, live: l.live } : null;
  }

  listLanguages(): readonly Language[] {
    return [...this.languages.values()]
      .filter((l) => l.live)
      .sort(bySort)
      .map((l) => ({ code: l.code, name: l.name }));
  }
}
