import type { AdminBellApi, BellNotice } from '@/features/admin-bell/api/contract';

/** An in-memory bell for development without the backend, and for tests. */
export function createMockAdminBellApi({
  notices,
  latencyMs = 150,
}: { notices?: BellNotice[]; latencyMs?: number } = {}): AdminBellApi & {
  push: (notice: BellNotice) => void;
} {
  let items: BellNotice[] = notices ?? [
    {
      id: 'ntc_1',
      type: 'resource.added',
      title: 'Amara Nwosu added a resource',
      body: 'Sepsis First Hour Notes, for PLAB 1.',
      link: '/resources/res_sepsis',
      readAt: null,
      createdAt: '2026-12-22T09:00:00.000Z',
    },
  ];
  const wait = () => new Promise((resolve) => setTimeout(resolve, latencyMs));
  const unreadCount = () => items.filter((item) => item.readAt === null).length;

  return {
    async list() {
      await wait();
      return { items, unreadCount: unreadCount(), nextCursor: null };
    },
    async markRead(id) {
      await wait();
      const now = new Date().toISOString();
      items = items.map((item) =>
        item.id === id && !item.readAt ? { ...item, readAt: now } : item,
      );
      return { unreadCount: unreadCount() };
    },
    async markAllRead() {
      await wait();
      const now = new Date().toISOString();
      items = items.map((item) => (item.readAt ? item : { ...item, readAt: now }));
      return { unreadCount: 0 };
    },
    push(notice) {
      items = [notice, ...items];
    },
  };
}
