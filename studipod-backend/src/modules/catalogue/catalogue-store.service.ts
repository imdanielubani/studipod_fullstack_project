import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { CatalogueStatus } from '../../database/prisma/generated/client';
import { CatalogueSnapshot } from './catalogue-snapshot';

/** How long a snapshot is reused. Edits on this server refresh it at once; other servers within this time. */
export const SNAPSHOT_TTL_MS = 30_000;

type Timezones = { id: string; name: string }[];

function isTimezones(value: unknown): value is Timezones {
  return (
    Array.isArray(value) &&
    value.every(
      (z) =>
        typeof z === 'object' &&
        z !== null &&
        typeof (z as { id?: unknown }).id === 'string' &&
        typeof (z as { name?: unknown }).name === 'string',
    )
  );
}

/** Loads the catalogue from the database into a cached snapshot. */
@Injectable()
export class CatalogueStore {
  private cached: { at: number; snapshot: CatalogueSnapshot } | null = null;
  private loading: Promise<CatalogueSnapshot> | null = null;
  /** Bumped on every change, so a load that started before it is not cached. */
  private generation = 0;

  constructor(private readonly prisma: PrismaService) {}

  async snapshot(): Promise<CatalogueSnapshot> {
    if (this.cached && Date.now() - this.cached.at < SNAPSHOT_TTL_MS) return this.cached.snapshot;
    if (!this.loading) {
      const loading = this.load().finally(() => {
        // Only clear our own load: invalidate() may have started a newer one.
        if (this.loading === loading) this.loading = null;
      });
      this.loading = loading;
    }
    return this.loading;
  }

  /** Call after any change so this server serves it straight away. */
  invalidate(): void {
    this.generation += 1;
    this.cached = null;
    this.loading = null;
  }

  private async load(): Promise<CatalogueSnapshot> {
    const generation = this.generation;
    const [exams, professions, groups, levels, languages, regions, countries] = await Promise.all([
      this.prisma.catalogueExam.findMany(),
      this.prisma.catalogueProfession.findMany(),
      this.prisma.catalogueProfessionGroup.findMany(),
      this.prisma.catalogueEducationLevel.findMany(),
      this.prisma.catalogueLanguage.findMany(),
      this.prisma.catalogueRegion.findMany(),
      this.prisma.catalogueCountrySetting.findMany(),
    ]);
    const live = (s: CatalogueStatus) => s === CatalogueStatus.LIVE;
    const snapshot = new CatalogueSnapshot({
      exams: exams.map((e) => ({
        id: e.id,
        name: e.name,
        countryCode: e.countryCode,
        groupId: e.groupId,
        organisation: e.organisation,
        summary: e.summary,
        about: e.about,
        covers: e.covers,
        usualMonths: [...e.usualMonths].sort((a, b) => a - b),
        live: live(e.status),
        sortOrder: e.sortOrder,
      })),
      professions: professions.map((p) => ({
        id: p.id,
        name: p.name,
        groupId: p.groupId,
        popular: p.popular,
        live: live(p.status),
        sortOrder: p.sortOrder,
      })),
      groups: groups.map((g) => ({ id: g.id, name: g.name, sortOrder: g.sortOrder })),
      levels: levels.map((l) => ({
        id: l.id,
        name: l.name,
        shortName: l.shortName,
        hint: l.hint,
        live: live(l.status),
        sortOrder: l.sortOrder,
      })),
      languages: languages.map((l) => ({
        code: l.code,
        name: l.name,
        live: live(l.status),
        sortOrder: l.sortOrder,
      })),
      regions: regions.map((r) => ({
        id: r.id,
        slug: r.slug,
        countryCode: r.countryCode,
        name: r.name,
        timezones: isTimezones(r.timezones) ? r.timezones : [],
        live: live(r.status),
        sortOrder: r.sortOrder,
      })),
      countries: countries.map((c) => ({
        code: c.code,
        hidden: c.hidden,
        regionKind: c.regionKind === 'state' ? 'state' : 'region',
      })),
    });
    if (generation === this.generation) this.cached = { at: Date.now(), snapshot };
    return snapshot;
  }
}
