import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  captureInstallPrompt,
  installPlatformOf,
  isIosDevice,
  isIosSafari,
  isRunningInstalled,
  promptInstall,
  resetInstallCapture,
  useInstallPromptStore,
} from '@/features/app-prompts/lib/install-state';

const UA = {
  iPhoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iPhoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  iPadDesktopSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  macSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  androidChrome:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};

function mediaWindow(matches: boolean) {
  return {
    matchMedia: vi.fn((query: string) => ({ matches, media: query }) as MediaQueryList),
  };
}

/** A fake `beforeinstallprompt` with the browser's answer. */
function installEvent(outcome: 'accepted' | 'dismissed') {
  const event = new Event('beforeinstallprompt', { cancelable: true });
  const prompt = vi.fn(async () => undefined);
  Object.assign(event, { prompt, userChoice: Promise.resolve({ outcome, platform: 'web' }) });
  return { event, prompt };
}

afterEach(() => {
  resetInstallCapture();
});

describe('running installed', () => {
  it('is installed in a standalone (or other app) display mode', () => {
    const win = mediaWindow(true);
    expect(isRunningInstalled(win, { userAgent: UA.androidChrome })).toBe(true);
    expect(win.matchMedia).toHaveBeenCalledWith(
      expect.stringContaining('display-mode: standalone'),
    );
  });

  it('is a browser tab otherwise', () => {
    expect(isRunningInstalled(mediaWindow(false), { userAgent: UA.androidChrome })).toBe(false);
  });

  it('trusts navigator.standalone on iOS Home Screen apps', () => {
    expect(
      isRunningInstalled(mediaWindow(false), { userAgent: UA.iPhoneSafari, standalone: true }),
    ).toBe(true);
  });

  it('is a tab where media queries are not available', () => {
    expect(isRunningInstalled({} as Window, { userAgent: UA.androidChrome })).toBe(false);
  });
});

describe('platform', () => {
  it('finds Safari on iPhone', () => {
    const nav = { userAgent: UA.iPhoneSafari, maxTouchPoints: 5 };
    expect(isIosDevice(nav)).toBe(true);
    expect(isIosSafari(nav)).toBe(true);
    expect(installPlatformOf(nav)).toBe('iosSafari');
  });

  it('treats a touch-screen "Mac" as an iPad (iPadOS asks for desktop sites)', () => {
    const nav = { userAgent: UA.iPadDesktopSafari, maxTouchPoints: 5 };
    expect(isIosDevice(nav)).toBe(true);
    expect(installPlatformOf(nav)).toBe('iosSafari');
  });

  it('keeps a real Mac (no touch) out', () => {
    const nav = { userAgent: UA.macSafari, maxTouchPoints: 0 };
    expect(isIosDevice(nav)).toBe(false);
    expect(installPlatformOf(nav)).toBe('other');
  });

  it('knows other iOS browsers are not Safari', () => {
    const nav = { userAgent: UA.iPhoneChrome, maxTouchPoints: 5 };
    expect(isIosSafari(nav)).toBe(false);
    expect(installPlatformOf(nav)).toBe('iosOther');
  });

  it('treats Android and desktop as other', () => {
    expect(installPlatformOf({ userAgent: UA.androidChrome, maxTouchPoints: 5 })).toBe('other');
    expect(installPlatformOf(undefined)).toBe('other');
  });
});

describe('install prompt', () => {
  it('keeps the browser prompt for later and stops the mini bar', () => {
    captureInstallPrompt();
    const { event } = installEvent('accepted');
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(useInstallPromptStore.getState().event).toBe(event);
  });

  it('listens once, however often it is started', () => {
    captureInstallPrompt();
    captureInstallPrompt();
    const { event } = installEvent('accepted');
    const preventDefault = vi.spyOn(event, 'preventDefault');
    window.dispatchEvent(event);
    expect(preventDefault).toHaveBeenCalledTimes(1);
  });

  it('forgets the prompt once the app is installed', () => {
    captureInstallPrompt();
    window.dispatchEvent(installEvent('accepted').event);
    window.dispatchEvent(new Event('appinstalled'));
    expect(useInstallPromptStore.getState()).toMatchObject({ event: null, isInstalled: true });
  });

  it('shows the prompt and reports an accepted install', async () => {
    captureInstallPrompt();
    const { event, prompt } = installEvent('accepted');
    window.dispatchEvent(event);
    await expect(promptInstall()).resolves.toBe('accepted');
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(useInstallPromptStore.getState()).toMatchObject({ event: null, isInstalled: true });
  });

  it('reports a dismissed prompt, which cannot be shown again', async () => {
    captureInstallPrompt();
    window.dispatchEvent(installEvent('dismissed').event);
    await expect(promptInstall()).resolves.toBe('dismissed');
    expect(useInstallPromptStore.getState().isInstalled).toBe(false);
    await expect(promptInstall()).resolves.toBe('unavailable');
  });

  it('reports no prompt when the browser never offered one', async () => {
    await expect(promptInstall()).resolves.toBe('unavailable');
  });

  it('treats a prompt that throws as unavailable', async () => {
    captureInstallPrompt();
    const { event, prompt } = installEvent('accepted');
    prompt.mockRejectedValueOnce(new Error('already shown'));
    window.dispatchEvent(event);
    await expect(promptInstall()).resolves.toBe('unavailable');
  });
});
