'use client';

import { useEffect } from 'react';

import { sessionsSource } from '../api';
import { useFreeTimesQuery } from '../hooks/use-sessions';
import { toTimeSlot } from '../lib/session-mapper';
import { useSessionsStore } from '../lib/sessions-store';

const IS_SAMPLE = sessionsSource() === 'sample';

type FreeTimesSyncProps = {
  /** The partners the times must suit (you're always included). */
  partnerIds: readonly string[];
  minutes: number;
};

/**
 * Loads the times you and these partners are all free into the shared store, where the time
 * pickers (New session, Suggest another time, Reschedule) read them. Does nothing with the
 * built-in sample, whose free times are already there.
 */
export function FreeTimesSync(props: FreeTimesSyncProps) {
  return IS_SAMPLE ? null : <LiveFreeTimes {...props} />;
}

function LiveFreeTimes({ partnerIds, minutes }: FreeTimesSyncProps) {
  const key = [...partnerIds].sort().join(',');
  const query = useFreeTimesQuery(key ? { with: key.split(','), minutes, days: 14 } : null);

  useEffect(() => {
    const store = useSessionsStore.getState();
    if (!key) {
      store.setFreeTimes([]);
      return;
    }
    if (query.data) store.setFreeTimes(query.data.map((slot) => toTimeSlot(slot)));
  }, [key, query.data]);

  return null;
}
