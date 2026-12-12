import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma } from '../../database/prisma/generated/client';
import { DEFAULT_BOOKING_SETTINGS, type BookingSettings } from './bookings.constants';
import { bookingSettingsFromStored, pickBookingSettings } from './booking-settings';

const CACHE_MS = 30_000;
const ROW_ID = 1;

export interface SavedBookingSettings {
  readonly settings: BookingSettings;
  readonly updatedAt: Date | null;
  readonly updatedBy: { readonly id: string; readonly name: string } | null;
}

/** The booking rules in force: the saved row over the defaults, cached briefly. */
@Injectable()
export class BookingSettingsService {
  private readonly logger = new Logger(BookingSettingsService.name);
  private cached: { settings: BookingSettings; at: number } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  /** For the webapp. Falls back to the defaults if the database can't be read. */
  async current(): Promise<BookingSettings> {
    if (this.cached && Date.now() - this.cached.at < CACHE_MS) return this.cached.settings;
    try {
      const row = await this.prisma.bookingSettings.findUnique({ where: { id: ROW_ID } });
      const settings = row ? bookingSettingsFromStored(row.rules) : DEFAULT_BOOKING_SETTINGS;
      this.cached = { settings, at: Date.now() };
      return settings;
    } catch (error: unknown) {
      this.logger.error(
        'Booking settings could not be read; using the defaults',
        error instanceof Error ? error.stack : String(error),
      );
      return DEFAULT_BOOKING_SETTINGS;
    }
  }

  /** For the admin page: never cached, with who changed it last. */
  async saved(): Promise<SavedBookingSettings> {
    const row = await this.prisma.bookingSettings.findUnique({
      where: { id: ROW_ID },
      include: { updatedBy: { select: { id: true, firstName: true, lastName: true } } },
    });
    if (!row) return { settings: DEFAULT_BOOKING_SETTINGS, updatedAt: null, updatedBy: null };
    return {
      settings: bookingSettingsFromStored(row.rules),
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

  /** Stores already-checked settings; the webapp uses them at once. */
  async save(settings: BookingSettings, administratorId: string): Promise<void> {
    const rules = pickBookingSettings(settings) as unknown as Prisma.InputJsonObject;
    await this.prisma.bookingSettings.upsert({
      where: { id: ROW_ID },
      create: { id: ROW_ID, rules, updatedById: administratorId },
      update: { rules, updatedById: administratorId },
    });
    this.cached = null;
  }
}
