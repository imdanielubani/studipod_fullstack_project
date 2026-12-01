'use client';

import { useEffect, useState } from 'react';

const MINUTE_MS = 60_000;

/** "GMT+0", "GMT−5", "GMT+5:30" (U+2212 minus) for a zone at the given moment. */
export function formatGmtOffset(timeZone: string, at: number): string {
  try {
    const part = new Intl.DateTimeFormat('en-GB', { timeZone, timeZoneName: 'shortOffset' })
      .formatToParts(at)
      .find((item) => item.type === 'timeZoneName')?.value;
    if (!part || part === 'GMT' || part === 'UTC') return 'GMT+0';
    return part.replace('UTC', 'GMT').replace('-', '−');
  } catch {
    return 'GMT';
  }
}

/** Local 24-hour time in the zone, "19:42". */
export function formatZoneTime(timeZone: string, at: number): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(at);
  } catch {
    return '';
  }
}

/** The current time, refreshed at the start of every minute. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    const timeout = setTimeout(
      () => {
        setNow(Date.now());
        interval = setInterval(() => setNow(Date.now()), MINUTE_MS);
      },
      MINUTE_MS - (Date.now() % MINUTE_MS),
    );
    return () => {
      clearTimeout(timeout);
      if (interval) clearInterval(interval);
    };
  }, []);

  return now;
}
