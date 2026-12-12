/** Design states reachable with `?preview=` on the Notifications page. */
export const NOTIFICATIONS_PREVIEWS = ['default', 'loading', 'empty', 'error'] as const;
export type NotificationsPreview = (typeof NOTIFICATIONS_PREVIEWS)[number];

export function parseNotificationsPreview(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value;
  return NOTIFICATIONS_PREVIEWS.find((preview) => preview === raw) ?? 'default';
}
