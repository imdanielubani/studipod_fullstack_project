import { Module } from '@nestjs/common';
import { BookingSettingsService } from './booking-settings.service';
import { BookingsStoreService } from './bookings-store.service';

/** Study sessions: the booking rules, reads and housekeeping; used by webapp Sessions and admin Bookings. */
@Module({
  providers: [BookingSettingsService, BookingsStoreService],
  exports: [BookingSettingsService, BookingsStoreService],
})
export class BookingsModule {}
