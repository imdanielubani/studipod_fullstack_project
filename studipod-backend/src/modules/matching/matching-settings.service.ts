import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma } from '../../database/prisma/generated/client';
import { DEFAULT_MATCHING_SETTINGS, type MatchingSettings } from './matching.constants';
import { pickSettings, settingsFromStored } from './matching-settings';

const CACHE_MS = 30_000;
const ROW_ID = 1;

export interface SavedMatchingSettings {
  readonly settings: MatchingSettings;
  readonly updatedAt: Date | null;
  readonly updatedBy: { readonly id: string; readonly name: string } | null;
}

/** The matching rules in force: the saved row over the defaults, cached briefly. */
@Injectable()
export class MatchingSettingsService {
  private readonly logger = new Logger(MatchingSettingsService.name);
  private cached: { settings: MatchingSettings; at: number } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  /** For Find partners. Falls back to the defaults if the database can't be read. */
  async current(): Promise<MatchingSettings> {
    if (this.cached && Date.now() - this.cached.at < CACHE_MS) return this.cached.settings;
    try {
      const row = await this.prisma.matchingSettings.findUnique({ where: { id: ROW_ID } });
      const settings = row ? settingsFromStored(row.rules) : DEFAULT_MATCHING_SETTINGS;
      this.cached = { settings, at: Date.now() };
      return settings;
    } catch (error: unknown) {
      this.logger.error(
        'Matching settings could not be read; using the defaults',
        error instanceof Error ? error.stack : String(error),
      );
      return DEFAULT_MATCHING_SETTINGS;
    }
  }

  /** For the admin page: never cached, with who changed it last. */
  async saved(): Promise<SavedMatchingSettings> {
    const row = await this.prisma.matchingSettings.findUnique({
      where: { id: ROW_ID },
      include: { updatedBy: { select: { id: true, firstName: true, lastName: true } } },
    });
    if (!row) return { settings: DEFAULT_MATCHING_SETTINGS, updatedAt: null, updatedBy: null };
    return {
      settings: settingsFromStored(row.rules),
      updatedAt: row.updatedAt,
      updatedBy: row.updatedBy
        ? {
            id: row.updatedBy.id,
            name: `${row.updatedBy.firstName} ${row.updatedBy.lastName}`.trim(),
          }
        : null,
    };
  }

  /** Forgets the cached rules; the next read goes to the database. */
  invalidate(): void {
    this.cached = null;
  }

  /** Stores already-checked settings; Find partners uses them at once. */
  async save(settings: MatchingSettings, administratorId: string): Promise<void> {
    const rules = pickSettings(settings) as unknown as Prisma.InputJsonObject;
    await this.prisma.matchingSettings.upsert({
      where: { id: ROW_ID },
      create: { id: ROW_ID, rules, updatedById: administratorId },
      update: { rules, updatedById: administratorId },
    });
    this.cached = null;
  }
}
