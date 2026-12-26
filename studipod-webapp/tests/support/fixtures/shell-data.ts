import type { ShellData } from '@/features/app-shell/lib/shell-data';

/** Badge counts and plan for shell tests (what the stores would answer). */
export const SAMPLE_SHELL_DATA: Omit<ShellData, 'user'> = {
  counts: { sessionRequests: 2, unreadMessages: 3 },
  hasUnreadNotifications: false,
  plan: 'free',
  billing: null,
};
