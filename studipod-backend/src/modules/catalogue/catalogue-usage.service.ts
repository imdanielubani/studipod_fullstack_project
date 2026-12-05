import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

/** Candidates per catalogue item, counted from saved onboarding answers. */
export interface CatalogueUsage {
  readonly exams: ReadonlyMap<string, number>;
  readonly professions: ReadonlyMap<string, number>;
  readonly levels: ReadonlyMap<string, number>;
  readonly mainLanguages: ReadonlyMap<string, number>;
  readonly otherLanguages: ReadonlyMap<string, number>;
  readonly countries: ReadonlyMap<string, number>;
  /** Keyed "GB|london". */
  readonly regions: ReadonlyMap<string, number>;
}

type Row = { key: string | null; n: bigint | number };
const toMap = (rows: Row[]): Map<string, number> =>
  new Map(rows.filter((r) => r.key).map((r) => [r.key as string, Number(r.n)]));

/** How long list counts are reused. */
export const USAGE_TTL_MS = 15_000;

@Injectable()
export class CatalogueUsageService {
  private cached: { at: number; usage: Promise<CatalogueUsage> } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Counts for list screens, reused for a few seconds so repeated views don't rescan
   * every candidate. Pass `fresh` before a delete, where a stale count could hide a user.
   */
  usage(options: { fresh?: boolean } = {}): Promise<CatalogueUsage> {
    const now = Date.now();
    if (!options.fresh && this.cached && now - this.cached.at < USAGE_TTL_MS) {
      return this.cached.usage;
    }
    const usage = this.count();
    this.cached = { at: now, usage };
    usage.catch(() => {
      if (this.cached?.usage === usage) this.cached = null;
    });
    return usage;
  }

  /** Drops the reused counts, after a change the next list should show at once. */
  invalidate(): void {
    this.cached = null;
  }

  private async count(): Promise<CatalogueUsage> {
    const [exams, professions, levels, main, other, countries, regions] = await Promise.all([
      this.prisma.$queryRaw<
        Row[]
      >`SELECT e ->> 'examId' AS key, count(*) AS n FROM candidate_onboarding o, jsonb_array_elements(COALESCE(o.answers -> 'exam' -> 'exams', '[]'::jsonb)) e GROUP BY 1`,
      this.prisma.$queryRaw<
        Row[]
      >`SELECT answers -> 'profession' ->> 'professionId' AS key, count(*) AS n FROM candidate_onboarding GROUP BY 1`,
      this.prisma.$queryRaw<
        Row[]
      >`SELECT answers -> 'profession' ->> 'educationLevelId' AS key, count(*) AS n FROM candidate_onboarding GROUP BY 1`,
      this.prisma.$queryRaw<
        Row[]
      >`SELECT answers -> 'study-style' -> 'languages' ->> 0 AS key, count(*) AS n FROM candidate_onboarding GROUP BY 1`,
      this.prisma.$queryRaw<
        Row[]
      >`SELECT l.value AS key, count(*) AS n FROM candidate_onboarding o, jsonb_array_elements_text(COALESCE(o.answers -> 'study-style' -> 'languages', '[]'::jsonb)) WITH ORDINALITY AS l(value, pos) WHERE l.pos > 1 GROUP BY 1`,
      this.prisma.$queryRaw<
        Row[]
      >`SELECT c AS key, count(*) AS n FROM candidate_onboarding o, jsonb_array_elements_text(COALESCE(o.answers -> 'location' -> 'countries', '[]'::jsonb)) c GROUP BY 1`,
      this.prisma.$queryRaw<
        Row[]
      >`SELECT (answers -> 'location' ->> 'homeCountry') || '|' || (answers -> 'location' ->> 'regionId') AS key, count(*) AS n FROM candidate_onboarding WHERE answers -> 'location' IS NOT NULL GROUP BY 1`,
    ]);
    return {
      exams: toMap(exams),
      professions: toMap(professions),
      levels: toMap(levels),
      mainLanguages: toMap(main),
      otherLanguages: toMap(other),
      countries: toMap(countries),
      regions: toMap(regions),
    };
  }
}
