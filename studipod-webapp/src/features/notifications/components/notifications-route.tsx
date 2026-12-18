'use client';

import { useRouteSearchParams } from '@/hooks/use-route-search-params';

import { parseNotificationsPreview } from '../lib/preview';
import { NotificationsPage } from './notifications-page';

/** `/notifications?preview=`, read in the browser so the page is static. */
export function NotificationsRoute() {
  const preview = parseNotificationsPreview(useRouteSearchParams().preview);
  return <NotificationsPage key={preview} preview={preview} />;
}
