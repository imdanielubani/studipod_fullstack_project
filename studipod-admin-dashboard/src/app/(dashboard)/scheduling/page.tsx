import type { Metadata } from 'next';

import { BookingSettingsPage } from '@/features/booking-management/components/settings/booking-settings-page';

export const metadata: Metadata = { title: 'Booking settings' };

export default function BookingSettingsRoute() {
  return <BookingSettingsPage />;
}
