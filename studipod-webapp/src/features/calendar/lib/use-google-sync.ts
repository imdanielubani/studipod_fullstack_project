'use client';

import type { CalendarConnection } from '@/features/settings/api/account';
import { useCalendarConnections } from '@/features/settings/hooks/use-account';

/** Google Calendar sync as the Calendar shows it. */
export type SyncStatus = 'off' | 'connected' | 'stopped';

export type GoogleSync = {
  status: SyncStatus;
  /** False when StudiPod can't connect Google Calendar yet. */
  isAvailable: boolean;
  /** The saved connection, when the API answered. */
  connection: CalendarConnection | null;
};

/**
 * Google Calendar sync on the Calendar page: the same connection as Settings › Connected
 * accounts (connected, broken = "stopped", or off).
 */
export function useGoogleSync(): GoogleSync {
  const connections = useCalendarConnections();
  const connection = connections.data?.find((entry) => entry.provider === 'google') ?? null;
  const isAvailable = connection?.available ?? true;
  if (connection?.status === 'connected') return { status: 'connected', isAvailable, connection };
  if (connection?.status === 'broken') return { status: 'stopped', isAvailable, connection };
  return { status: 'off', isAvailable, connection };
}
