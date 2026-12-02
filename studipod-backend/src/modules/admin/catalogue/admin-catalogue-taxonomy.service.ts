import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import { CatalogueStatus, Prisma } from '../../../database/prisma/generated/client';
import { CatalogueStore } from '../../catalogue/catalogue-store.service';
import { CatalogueUsageService } from '../../catalogue/catalogue-usage.service';
import {
  COUNTRY_CODES,
  countryName,
  countryTimezones,
  isKnownCountry,
} from '../../catalogue/countries';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import { ADMIN_CATALOGUE_AUDIT as AUDIT, isTimeZone, slugify } from './admin-catalogue.constants';
import {
  catalogueDuplicate,
  catalogueInUse,
  catalogueInvalid,
  catalogueNotFound,
} from './admin-catalogue.errors';
import type {
  AdminCreateRegionDto,
  AdminTimezoneDto,
  AdminUpdateRegionDto,
} from './dto/admin-catalogue.dto';

export interface AdminCountryView {
  code: string;
  name: string;
  hidden: boolean;
  regionKind: 'region' | 'state';
  regions: number;
  timezones: string[];
  exams: number;
  candidates: number;
}
export interface AdminRegionView {
  id: string;
  slug: string;
  countryCode: string;
  name: string;
  timezones: { id: string; name: string }[];
  status: 'live' | 'hidden';
  candidates: number;
}

type Actor = AuthenticatedAdministrator;
type Zones = { id: string; name: string }[];
const asZones = (v: unknown): Zones => (Array.isArray(v) ? (v as Zones) : []);
const isUnique = (e: unknown): boolean =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

/** Countries (show or hide) and their regions with time zones. */
@Injectable()
export class AdminCatalogueTaxonomyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: CatalogueStore,
    private readonly usage: CatalogueUsageService,
    private readonly audit: AuditLogService,
  ) {}

  async listCountries(): Promise<AdminCountryView[]> {
    const [settings, regions, exams, usage] = await Promise.all([
      this.prisma.catalogueCountrySetting.findMany(),
      this.prisma.catalogueRegion.findMany({ where: { status: CatalogueStatus.LIVE } }),
      this.prisma.catalogueExam.groupBy({
        by: ['countryCode'],
        where: { status: CatalogueStatus.LIVE },
        _count: { _all: true },
      }),
      this.usage.usage(),
    ]);
    const setting = new Map(settings.map((s) => [s.code, s]));
    const examCount = new Map(exams.map((e) => [e.countryCode, e._count._all]));
    const byCountry = new Map<string, typeof regions>();
    regions.forEach((r) =>
      byCountry.set(r.countryCode, [...(byCountry.get(r.countryCode) ?? []), r]),
    );
    return COUNTRY_CODES.map((code): AdminCountryView => {
      const own = byCountry.get(code) ?? [];
      const zones = own.length
        ? [...new Set(own.flatMap((r) => asZones(r.timezones).map((z) => z.id)))]
        : countryTimezones(code).map((z) => z.id);
      return {
        code,
        name: countryName(code),
        hidden: setting.get(code)?.hidden ?? false,
        regionKind: setting.get(code)?.regionKind === 'state' ? 'state' : 'region',
        regions: own.length,
        timezones: zones,
        exams: examCount.get(code) ?? 0,
        candidates: usage.countries.get(code) ?? 0,
      };
    }).sort((a, b) => b.candidates - a.candidates || a.name.localeCompare(b.name, 'en-GB'));
  }

  async setCountryHidden(
    code: string,
    hidden: boolean,
    actor: Actor,
    context: RequestContext,
  ): Promise<AdminCountryView> {
    if (!isKnownCountry(code)) throw catalogueNotFound('country');
    await this.prisma.catalogueCountrySetting.upsert({
      where: { code },
      create: { code, hidden, updatedById: actor.id },
      update: { hidden, updatedById: actor.id },
    });
    await this.changed(hidden ? AUDIT.countryHidden : AUDIT.countryShown, actor, context, { code });
    const view = (await this.listCountries()).find((c) => c.code === code);
    if (!view) throw catalogueNotFound('country');
    return view;
  }

  async listRegions(code: string): Promise<AdminRegionView[]> {
    if (!isKnownCountry(code)) throw catalogueNotFound('country');
    const [rows, usage] = await Promise.all([
      this.prisma.catalogueRegion.findMany({
        where: { countryCode: code },
        orderBy: { sortOrder: 'asc' },
      }),
      this.usage.usage(),
    ]);
    return rows.map((r) => this.view(r, usage.regions.get(`${code}|${r.slug}`) ?? 0));
  }

  async createRegion(
    code: string,
    input: AdminCreateRegionDto,
    actor: Actor,
    context: RequestContext,
  ): Promise<AdminRegionView> {
    if (!isKnownCountry(code)) throw catalogueNotFound('country');
    const timezones = this.zones(input.timezones, input.name);
    let slug = slugify(input.name);
    if (slug === 'all') slug = 'all-region';
    for (
      let n = 2;
      await this.prisma.catalogueRegion.findUnique({
        where: { countryCode_slug: { countryCode: code, slug } },
      });
      n += 1
    )
      slug = `${slugify(input.name)}-${n}`;
    const max = await this.prisma.catalogueRegion.aggregate({
      where: { countryCode: code },
      _max: { sortOrder: true },
    });
    try {
      const r = await this.prisma.catalogueRegion.create({
        data: {
          countryCode: code,
          slug,
          name: input.name,
          timezones,
          sortOrder: (max._max.sortOrder ?? -1) + 1,
        },
      });
      await this.changed(AUDIT.regionAdded, actor, context, {
        countryCode: code,
        region: slug,
        name: input.name,
      });
      return this.view(r, 0);
    } catch (e: unknown) {
      if (isUnique(e))
        throw catalogueDuplicate(
          'name',
          `${input.name} is already a region in ${countryName(code)}.`,
        );
      throw e;
    }
  }

  async updateRegion(
    id: string,
    input: AdminUpdateRegionDto,
    actor: Actor,
    context: RequestContext,
  ): Promise<AdminRegionView> {
    const current = await this.prisma.catalogueRegion.findUnique({ where: { id } });
    if (!current) throw catalogueNotFound('region');
    const timezones = input.timezones
      ? this.zones(input.timezones, input.name ?? current.name)
      : undefined;
    try {
      const r = await this.prisma.catalogueRegion.update({
        where: { id },
        data: { ...(input.name ? { name: input.name } : {}), ...(timezones ? { timezones } : {}) },
      });
      await this.changed(AUDIT.regionEdited, actor, context, {
        countryCode: r.countryCode,
        region: r.slug,
        changes: { name: input.name ?? null, timezones: timezones?.map((z) => z.id) ?? null },
      });
      return this.view(
        r,
        (await this.usage.usage()).regions.get(`${r.countryCode}|${r.slug}`) ?? 0,
      );
    } catch (e: unknown) {
      if (isUnique(e))
        throw catalogueDuplicate(
          'name',
          `${input.name} is already a region in ${countryName(current.countryCode)}.`,
        );
      throw e;
    }
  }

  async deleteRegion(id: string, actor: Actor, context: RequestContext): Promise<void> {
    const r = await this.prisma.catalogueRegion.findUnique({ where: { id } });
    if (!r) throw catalogueNotFound('region');
    const used =
      (await this.usage.usage({ fresh: true })).regions.get(`${r.countryCode}|${r.slug}`) ?? 0;
    if (used > 0)
      throw catalogueInUse(
        `${used.toLocaleString('en-GB')} candidates live in ${r.name}. Rename it instead.`,
        { candidates: used },
      );
    await this.prisma.catalogueRegion.delete({ where: { id } });
    await this.changed(AUDIT.regionDeleted, actor, context, {
      countryCode: r.countryCode,
      region: r.slug,
      name: r.name,
    });
  }

  /** Valid, distinct IANA zones; names default to the region name (one zone) or the zone's city. */
  private zones(input: readonly AdminTimezoneDto[], regionName: string): Zones {
    const ids = input.map((z) => z.id.trim());
    const bad = ids.find((id) => !isTimeZone(id));
    if (bad)
      throw catalogueInvalid(
        'timezones',
        'unknownTimeZone',
        `“${bad}” isn’t a time zone. Use an IANA name such as Europe/London.`,
      );
    if (new Set(ids).size !== ids.length)
      throw catalogueInvalid('timezones', 'duplicate', 'Each time zone can be listed once.');
    return input.map((z, i) => ({
      id: ids[i] as string,
      name:
        z.name ||
        (input.length === 1
          ? regionName
          : ((ids[i] as string).split('/').pop()?.replace(/_/g, ' ') ?? regionName)),
    }));
  }

  private view(
    r: {
      id: string;
      slug: string;
      countryCode: string;
      name: string;
      timezones: unknown;
      status: CatalogueStatus;
    },
    candidates: number,
  ): AdminRegionView {
    return {
      id: r.id,
      slug: r.slug,
      countryCode: r.countryCode,
      name: r.name,
      timezones: asZones(r.timezones),
      status: r.status === CatalogueStatus.LIVE ? 'live' : 'hidden',
      candidates,
    };
  }

  private async changed(
    action: string,
    actor: Actor,
    context: RequestContext,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    this.store.invalidate();
    await this.audit.recordSafely({
      action,
      outcome: AuditOutcome.SUCCESS,
      administratorId: actor.id,
      email: actor.email,
      context,
      metadata: metadata as Prisma.InputJsonObject,
    });
  }
}
