/**
 * What this device remembers about the push and install banners, per candidate, in
 * `localStorage` (`studipod.prompts.<candidate id>`): when they first opened the app here,
 * whether they reached a meaningful moment, and each banner's Not now count and time.
 * Nothing personal is stored.
 */

export type PromptKind = 'push' | 'install';

/** How often a banner was put off with Not now, and when last. */
export type SnoozeRecord = { count: number; lastAt: number | null };

export type PromptMemory = {
  /** First time this candidate opened the app on this device (ms). */
  firstSeenAt: number;
  /** When they first had a conversation or a confirmed session (ms), or null. */
  momentAt: number | null;
  push: SnoozeRecord;
  install: SnoozeRecord;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Not now hides a banner for a while; after enough of them it stops for good. */
export const SNOOZE_RULES: Record<PromptKind, { windowMs: number; maxCount: number }> = {
  push: { windowMs: 14 * DAY_MS, maxCount: 3 },
  install: { windowMs: 30 * DAY_MS, maxCount: 2 },
};

/** The very first visit: let people look around before asking anything. */
export const FIRST_VISIT_QUIET_MS = 30_000;

const KEY_PREFIX = 'studipod.prompts.';

export function promptMemoryKey(candidateId: string): string {
  return `${KEY_PREFIX}${candidateId}`;
}

const EMPTY_RECORD: SnoozeRecord = { count: 0, lastAt: null };

export function freshMemory(now: number): PromptMemory {
  return { firstSeenAt: now, momentAt: null, push: EMPTY_RECORD, install: EMPTY_RECORD };
}

function isTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function recordOf(value: unknown): SnoozeRecord {
  if (typeof value !== 'object' || value === null) return EMPTY_RECORD;
  const { count, lastAt } = value as Record<string, unknown>;
  return {
    count: isTime(count) ? Math.floor(count) : 0,
    lastAt: isTime(lastAt) ? lastAt : null,
  };
}

/** Reads what was stored, checking every field (storage can be edited or out of date). */
export function parseMemory(raw: string | null): PromptMemory | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const data = value as Record<string, unknown>;
  if (!isTime(data.firstSeenAt)) return null;
  return {
    firstSeenAt: data.firstSeenAt,
    momentAt: isTime(data.momentAt) ? data.momentAt : null,
    push: recordOf(data.push),
    install: recordOf(data.install),
  };
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** This candidate's memory, started now on their first visit here. */
export function loadMemory(candidateId: string, now: number): PromptMemory {
  const store = storage();
  let stored: PromptMemory | null = null;
  try {
    stored = parseMemory(store?.getItem(promptMemoryKey(candidateId)) ?? null);
  } catch {
    stored = null;
  }
  if (stored) return stored;
  const fresh = freshMemory(now);
  saveMemory(candidateId, fresh);
  return fresh;
}

export function saveMemory(candidateId: string, memory: PromptMemory): void {
  try {
    storage()?.setItem(promptMemoryKey(candidateId), JSON.stringify(memory));
  } catch {
    // Private mode or a full disk: the banner then simply follows this visit's choices.
  }
}

/** Not now: one more strike, starting the quiet period from now. */
export function withSnooze(memory: PromptMemory, kind: PromptKind, now: number): PromptMemory {
  return { ...memory, [kind]: { count: memory[kind].count + 1, lastAt: now } };
}

export function withMoment(memory: PromptMemory, now: number): PromptMemory {
  return memory.momentAt === null ? { ...memory, momentAt: now } : memory;
}

/** Whether Not now still keeps this banner away (for its window, or for good). */
export function isSnoozed(record: SnoozeRecord, kind: PromptKind, now: number): boolean {
  const rule = SNOOZE_RULES[kind];
  if (record.count >= rule.maxCount) return true;
  return record.lastAt !== null && now - record.lastAt < rule.windowMs;
}

/** Still inside the first 30 seconds of the very first visit. */
export function isFirstVisitQuiet(memory: PromptMemory, now: number): boolean {
  return now - memory.firstSeenAt < FIRST_VISIT_QUIET_MS;
}
