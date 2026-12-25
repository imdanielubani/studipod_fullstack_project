import { z } from 'zod';

/** The header bell: each administrator's own notices (GET/POST /api/v1/admin/notifications). */

export const BELL_PAGE_SIZE = 20;

export const ADMIN_BELL_ENDPOINTS = {
  list: (before?: string) => {
    const params = new URLSearchParams({ limit: String(BELL_PAGE_SIZE) });
    if (before) params.set('before', before);
    return `admin/notifications?${params.toString()}`;
  },
  read: (id: string) => `admin/notifications/${encodeURIComponent(id)}/read`,
  readAll: 'admin/notifications/read-all',
} as const;

export const bellNoticeSchema = z.object({
  id: z.string(),
  /** "resource.added", "resource.reported" and more later. */
  type: z.string(),
  title: z.string(),
  body: z.string(),
  /** A console address, e.g. "/resources/…". */
  link: z.string().nullable(),
  readAt: z.string().nullable(),
  createdAt: z.string(),
});
export type BellNotice = z.infer<typeof bellNoticeSchema>;

const unread = z.number().int().min(0);

export const bellPageSchema = z.object({
  items: z.array(bellNoticeSchema),
  unreadCount: unread,
  nextCursor: z.string().nullable(),
});
export type BellPage = z.infer<typeof bellPageSchema>;

export const bellUnreadSchema = z.object({ unreadCount: unread });
export type BellUnread = z.infer<typeof bellUnreadSchema>;

export interface AdminBellApi {
  list(before?: string): Promise<BellPage>;
  markRead(id: string): Promise<BellUnread>;
  markAllRead(): Promise<BellUnread>;
}
