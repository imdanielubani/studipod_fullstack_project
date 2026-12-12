import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../../common/exceptions/api.exception';
import type { RequestContext } from '../../../common/utils/request-context';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { DEFAULT_BOOKING_SETTINGS, type BookingSettings } from '../../bookings/bookings.constants';
import {
  changedBookingKeys,
  checkBookingSettings,
  pickBookingSettings,
} from '../../bookings/booking-settings';
import { BookingSettingsService } from '../../bookings/booking-settings.service';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import { ADMIN_BOOKINGS_AUDIT } from './admin-bookings.constants';

export interface BookingSettingsView {
  readonly settings: BookingSettings;
  readonly defaults: BookingSettings;
  readonly updatedAt: string | null;
  readonly updatedBy: { readonly id: string; readonly name: string } | null;
}

/** Bookings › Booking settings. */
@Injectable()
export class AdminBookingsSettingsService {
  constructor(
    private readonly settings: BookingSettingsService,
    private readonly audit: AuditLogService,
  ) {}

  async get(): Promise<BookingSettingsView> {
    const saved = await this.settings.saved();
    return {
      settings: saved.settings,
      defaults: DEFAULT_BOOKING_SETTINGS,
      updatedAt: saved.updatedAt?.toISOString() ?? null,
      updatedBy: saved.updatedBy,
    };
  }

  async save(
    body: BookingSettings,
    admin: AuthenticatedAdministrator,
    context: RequestContext,
  ): Promise<BookingSettingsView> {
    const problems = checkBookingSettings(body);
    if (problems.length > 0) {
      throw new ApiException({
        status: HttpStatus.BAD_REQUEST,
        code: COMMON_ERROR_CODES.validationFailed,
        message: 'Some booking rules don’t fit together.',
        details: problems,
      });
    }
    const next = pickBookingSettings(body);
    const before = (await this.settings.saved()).settings;
    await this.settings.save(next, admin.id);
    await this.audit.record({
      action: ADMIN_BOOKINGS_AUDIT.settingsUpdated,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: { changed: changedBookingKeys(before, next) },
    });
    return this.get();
  }
}
