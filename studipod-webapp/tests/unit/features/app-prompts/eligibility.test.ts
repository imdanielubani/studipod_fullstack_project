import { describe, expect, it } from 'vitest';

import {
  chooseAppPrompts,
  installVariantFor,
  isPushEligible,
  type PushInput,
} from '@/features/app-prompts/lib/eligibility';
import {
  freshMemory,
  isSnoozed,
  loadMemory,
  parseMemory,
  promptMemoryKey,
  SNOOZE_RULES,
  withSnooze,
  type PromptMemory,
} from '@/features/app-prompts/lib/prompt-memory';

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_800_000_000_000;
/** Someone who first opened the app a week ago. */
const SETTLED: PromptMemory = freshMemory(NOW - 7 * DAY);

function push(overrides: Partial<PushInput> = {}): PushInput {
  return {
    pushView: 'off',
    isInstalled: false,
    platform: 'other',
    memory: SETTLED,
    now: NOW,
    ...overrides,
  };
}

describe('push banner eligibility', () => {
  it.each([
    ['checking', false],
    ['notSetUp', false],
    ['unsupported', false],
    ['blocked', false],
    ['on', false],
    ['off', true],
    [null, false],
  ] as const)('push %s → %s', (pushView, expected) => {
    expect(isPushEligible(push({ pushView }))).toBe(expected);
  });

  it('asks from the very first open, in the installed app and in a browser tab', () => {
    const firstOpen = freshMemory(NOW);
    expect(isPushEligible(push({ isInstalled: true, memory: firstOpen }))).toBe(true);
    expect(isPushEligible(push({ isInstalled: false, memory: firstOpen }))).toBe(true);
  });

  it('never asks in an iPhone or iPad browser tab, but does in the Home Screen app', () => {
    expect(isPushEligible(push({ platform: 'iosSafari' }))).toBe(false);
    expect(isPushEligible(push({ platform: 'iosOther' }))).toBe(false);
    expect(isPushEligible(push({ platform: 'iosSafari', isInstalled: true }))).toBe(true);
  });

  it('hides for 14 days after Not now', () => {
    const memory = withSnooze(SETTLED, 'push', NOW);
    expect(isPushEligible(push({ memory, now: NOW + 13 * DAY }))).toBe(false);
    expect(isPushEligible(push({ memory, now: NOW + 14 * DAY }))).toBe(true);
  });

  it('stops after the third Not now', () => {
    let memory = SETTLED;
    for (let strike = 0; strike < 3; strike += 1) memory = withSnooze(memory, 'push', NOW);
    expect(memory.push.count).toBe(3);
    expect(isPushEligible(push({ memory, now: NOW + 365 * DAY }))).toBe(false);
    const twice = withSnooze(withSnooze(SETTLED, 'push', NOW), 'push', NOW);
    expect(isPushEligible(push({ memory: twice, now: NOW + 15 * DAY }))).toBe(true);
  });
});

describe('install banner', () => {
  const base = {
    isInstalled: false,
    platform: 'other' as const,
    hasInstallPrompt: true,
    memory: SETTLED,
    now: NOW,
  };

  it('offers the browser prompt where one was captured', () => {
    expect(installVariantFor(base)).toBe('prompt');
  });

  it('shows the Home Screen steps in Safari on iPhone and iPad', () => {
    expect(installVariantFor({ ...base, hasInstallPrompt: false, platform: 'iosSafari' })).toBe(
      'iosSteps',
    );
  });

  it('shows nothing in browsers that cannot install, or once installed', () => {
    expect(installVariantFor({ ...base, hasInstallPrompt: false })).toBeNull();
    expect(
      installVariantFor({ ...base, hasInstallPrompt: false, platform: 'iosOther' }),
    ).toBeNull();
    expect(installVariantFor({ ...base, isInstalled: true })).toBeNull();
    expect(installVariantFor({ ...base, isInstalled: true, platform: 'iosSafari' })).toBeNull();
  });

  it('hides for 30 days after Not now, and stops after the second', () => {
    const once = withSnooze(SETTLED, 'install', NOW);
    expect(installVariantFor({ ...base, memory: once, now: NOW + 29 * DAY })).toBeNull();
    expect(installVariantFor({ ...base, memory: once, now: NOW + 30 * DAY })).toBe('prompt');
    const twice = withSnooze(once, 'install', NOW);
    expect(installVariantFor({ ...base, memory: twice, now: NOW + 365 * DAY })).toBeNull();
  });
});

describe('choosing banners', () => {
  const base = { install: null, isPushEligible: true, isHeld: false };

  it('shows every banner that applies at once, push first', () => {
    expect(chooseAppPrompts({ ...base, install: 'prompt' })).toEqual(['push', 'prompt']);
    expect(chooseAppPrompts({ ...base, install: 'iosSteps' })).toEqual(['push', 'iosSteps']);
    expect(chooseAppPrompts(base)).toEqual(['push']);
    expect(chooseAppPrompts({ ...base, isPushEligible: false, install: 'prompt' })).toEqual([
      'prompt',
    ]);
    expect(chooseAppPrompts({ ...base, isPushEligible: false })).toEqual([]);
  });

  it('waits only while held (onboarding, a popup, an open conversation, offline)', () => {
    expect(chooseAppPrompts({ ...base, install: 'prompt', isHeld: true })).toEqual([]);
  });
});

describe('prompt memory', () => {
  it('starts on the first visit and keeps it per candidate', () => {
    window.localStorage.clear();
    const first = loadMemory('c1', NOW);
    expect(first).toEqual(freshMemory(NOW));
    expect(loadMemory('c1', NOW + DAY).firstSeenAt).toBe(NOW);
    expect(loadMemory('c2', NOW + DAY).firstSeenAt).toBe(NOW + DAY);
    expect(window.localStorage.getItem(promptMemoryKey('c1'))).toContain(String(NOW));
  });

  it('ignores broken or edited storage', () => {
    expect(parseMemory(null)).toBeNull();
    expect(parseMemory('not json')).toBeNull();
    expect(parseMemory('[]')).toBeNull();
    expect(parseMemory(JSON.stringify({ firstSeenAt: 'soon' }))).toBeNull();
    expect(
      parseMemory(JSON.stringify({ firstSeenAt: 5, push: { count: -1, lastAt: 'x' }, install: 7 })),
    ).toEqual({
      firstSeenAt: 5,
      momentAt: null,
      push: { count: 0, lastAt: null },
      install: { count: 0, lastAt: null },
    });
  });

  it('counts each banner on its own', () => {
    const memory = withSnooze(SETTLED, 'install', NOW);
    expect(isSnoozed(memory.install, 'install', NOW)).toBe(true);
    expect(isSnoozed(memory.push, 'push', NOW)).toBe(false);
    expect(SNOOZE_RULES.push.maxCount).toBe(3);
    expect(SNOOZE_RULES.install.maxCount).toBe(2);
  });
});
