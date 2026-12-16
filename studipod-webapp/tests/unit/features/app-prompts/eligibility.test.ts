import { describe, expect, it } from 'vitest';

import { blockedHelpPlatformOf } from '@/features/app-prompts/lib/blocked-help';
import {
  chooseAppPrompts,
  installVariantFor,
  isPushEligible,
  type PushInput,
} from '@/features/app-prompts/lib/eligibility';
import {
  dismissedKey,
  legacyMemoryKey,
  loadDismissed,
  NOTHING_DISMISSED,
  parseDismissed,
  saveDismissed,
  withDismissed,
} from '@/features/app-prompts/lib/prompt-memory';
import { resetPromptStore, usePromptStore } from '@/features/app-prompts/lib/prompt-store';

function push(overrides: Partial<PushInput> = {}): PushInput {
  return {
    pushView: 'off',
    isInstalled: false,
    platform: 'other',
    isDismissed: false,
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
    expect(isPushEligible(push({ isInstalled: true }))).toBe(true);
    expect(isPushEligible(push({ isInstalled: false }))).toBe(true);
  });

  it('never asks in an iPhone or iPad browser tab, but does in the Home Screen app', () => {
    expect(isPushEligible(push({ platform: 'iosSafari' }))).toBe(false);
    expect(isPushEligible(push({ platform: 'iosOther' }))).toBe(false);
    expect(isPushEligible(push({ platform: 'iosSafari', isInstalled: true }))).toBe(true);
  });

  it('waits while push is being turned back on silently after signing in', () => {
    expect(isPushEligible(push({ isRestoringPush: true }))).toBe(false);
    expect(isPushEligible(push({ isRestoringPush: false }))).toBe(true);
  });

  it('hides after Not now for this visit only, with no limit on how often', () => {
    expect(isPushEligible(push({ isDismissed: true }))).toBe(false);
    // The next open starts with nothing dismissed, however many times it was put away before.
    expect(isPushEligible(push({ isDismissed: false }))).toBe(true);
  });
});

describe('install banner', () => {
  const base = {
    isInstalled: false,
    platform: 'other' as const,
    hasInstallPrompt: true,
    isDismissed: false,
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

  it('hides after Not now for this visit only', () => {
    expect(installVariantFor({ ...base, isDismissed: true })).toBeNull();
    expect(installVariantFor({ ...base, isDismissed: false })).toBe('prompt');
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

describe('Not now memory (this visit only)', () => {
  it('keeps choices for this visit in session storage, per candidate', () => {
    window.sessionStorage.clear();
    expect(loadDismissed('c1')).toEqual(NOTHING_DISMISSED);
    saveDismissed('c1', withDismissed(NOTHING_DISMISSED, 'push'));
    expect(loadDismissed('c1')).toEqual({ push: true, install: false });
    expect(loadDismissed('c2')).toEqual(NOTHING_DISMISSED);
    expect(window.sessionStorage.getItem(dismissedKey('c1'))).toBe(
      JSON.stringify({ push: true, install: false }),
    );
    expect(window.localStorage.getItem(dismissedKey('c1'))).toBeNull();
  });

  it('removes the day-based memory older versions kept', () => {
    window.sessionStorage.clear();
    window.localStorage.setItem(
      legacyMemoryKey('c1'),
      JSON.stringify({ firstSeenAt: 1, push: { count: 3, lastAt: 1 } }),
    );
    expect(loadDismissed('c1').push).toBe(false);
    expect(window.localStorage.getItem(legacyMemoryKey('c1'))).toBeNull();
  });

  it('ignores broken or edited storage', () => {
    expect(parseDismissed(null)).toEqual(NOTHING_DISMISSED);
    expect(parseDismissed('not json')).toEqual(NOTHING_DISMISSED);
    expect(parseDismissed('[]')).toEqual(NOTHING_DISMISSED);
    expect(parseDismissed(JSON.stringify({ push: 'yes', install: true }))).toEqual({
      push: false,
      install: true,
    });
  });

  it('puts a banner away and brings it back (after installing)', () => {
    window.sessionStorage.clear();
    resetPromptStore();
    const store = usePromptStore.getState();
    store.load('c1');
    store.setDismissed('c1', 'push', true);
    expect(usePromptStore.getState().dismissed.c1).toEqual({ push: true, install: false });
    usePromptStore.getState().setDismissed('c1', 'push', false);
    expect(usePromptStore.getState().dismissed.c1).toEqual(NOTHING_DISMISSED);
    expect(withDismissed(NOTHING_DISMISSED, 'install', false)).toBe(NOTHING_DISMISSED);
  });
});

describe('blocked help steps', () => {
  const agents = {
    androidChrome:
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    iPhone:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
    desktopChrome:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
    firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
    macSafari:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  };

  it.each([
    [agents.androidChrome, 0, 'androidChrome'],
    [agents.iPhone, 5, 'iosHomeScreen'],
    // iPadOS asks for desktop sites and reports a Mac with a touch screen.
    [agents.macSafari, 5, 'iosHomeScreen'],
    [agents.desktopChrome, 0, 'desktopChromium'],
    [agents.edge, 0, 'desktopChromium'],
    [agents.firefox, 0, 'firefox'],
    [agents.macSafari, 0, 'macSafari'],
    ['SomethingElse/1.0', 0, 'other'],
  ] as const)('%s → %s', (userAgent, maxTouchPoints, expected) => {
    expect(blockedHelpPlatformOf({ userAgent, maxTouchPoints })).toBe(expected);
  });

  it('falls back to general steps without a browser', () => {
    expect(blockedHelpPlatformOf(undefined)).toBe('other');
  });
});
