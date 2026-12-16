import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { CatalogueStore } from '../../catalogue/catalogue-store.service';
import {
  audienceWhere,
  normaliseAudience,
  type AnnouncementAudience,
} from '../../notifications/announcement-audience';
import { unknownAudience } from './admin-notifications.errors';

export interface AudienceOption {
  readonly value: string;
  readonly label: string;
}

export interface AudienceOptions {
  readonly countries: readonly AudienceOption[];
  readonly exams: readonly AudienceOption[];
}

/** An announcement's audience with names, as the dashboard shows it. */
export interface AudienceView {
  readonly countries: readonly AudienceOption[];
  readonly exams: readonly AudienceOption[];
  readonly verifiedOnly: boolean;
}

/**
 * Announcements › audience: the countries and exams to choose from (the catalogue), checking
 * a chosen audience, counting who it reaches, and naming it in the history.
 */
@Injectable()
export class AdminAnnouncementAudiences {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogue: CatalogueStore,
  ) {}

  async options(): Promise<AudienceOptions> {
    const snapshot = await this.catalogue.snapshot();
    return {
      countries: snapshot.listCountries().map((c) => ({ value: c.code, label: c.name })),
      exams: snapshot.listDirectoryExams().map((e) => ({ value: e.id, label: e.name })),
    };
  }

  /** The audience as given, normalised; refuses countries and exams not in the catalogue. */
  async checked(input: unknown): Promise<AnnouncementAudience> {
    const audience = normaliseAudience(input);
    if (audience.countries.length === 0 && audience.exams.length === 0) return audience;
    const options = await this.options();
    const countries = new Set(options.countries.map((option) => option.value));
    const exams = new Set(options.exams.map((option) => option.value));
    const country = audience.countries.find((code) => !countries.has(code));
    if (country) throw unknownAudience('countries', country);
    const exam = audience.exams.find((id) => !exams.has(id));
    if (exam) throw unknownAudience('exams', exam);
    return audience;
  }

  /** Active candidates in the audience now. */
  count(audience: AnnouncementAudience): Promise<number> {
    return this.prisma.user.count({ where: audienceWhere(audience) });
  }

  /** Names for stored audiences; one catalogue read for a whole page. */
  async namer(): Promise<(stored: unknown) => AudienceView> {
    const snapshot = await this.catalogue.snapshot();
    return (stored) => {
      const audience = normaliseAudience(stored);
      return {
        countries: audience.countries.map((code) => ({
          value: code,
          label: snapshot.countryName(code),
        })),
        exams: audience.exams.map((id) => ({
          value: id,
          label: snapshot.examDetails(id)?.name ?? 'An exam no longer in the catalogue',
        })),
        verifiedOnly: audience.verifiedOnly,
      };
    };
  }
}
