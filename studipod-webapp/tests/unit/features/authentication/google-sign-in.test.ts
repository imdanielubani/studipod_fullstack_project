import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type CodeClientConfig = {
  client_id: string;
  scope: string;
  ux_mode: string;
  select_account: boolean;
  state: string;
  callback: (response: { code?: string; state?: string; error?: string }) => void;
  error_callback: (error: { type?: string }) => void;
};

const CLIENT_ID = 'client-123.apps.googleusercontent.com';

let configs: CodeClientConfig[] = [];
const requestCode = vi.fn();

/** Google's script as it appears on `window` once loaded. */
function installGoogle() {
  const initCodeClient = vi.fn((config: CodeClientConfig) => {
    configs.push(config);
    return { requestCode };
  });
  (window as unknown as { google?: unknown }).google = { accounts: { oauth2: { initCodeClient } } };
  return initCodeClient;
}

/** The last pop-up's settings. */
function lastConfig(): CodeClientConfig {
  const config = configs.at(-1);
  if (!config) throw new Error('No pop-up was opened');
  return config;
}

async function load() {
  return import('@/features/authentication/api/google-sign-in');
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_GOOGLE_CLIENT_ID', CLIENT_ID);
  configs = [];
  requestCode.mockReset();
  delete (window as unknown as { google?: unknown }).google;
  document.head.querySelectorAll('script').forEach((script) => script.remove());
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('signInWithGoogle', () => {
  it("opens Google's pop-up for the code, asking for the email and name", async () => {
    installGoogle();
    const { signInWithGoogle, GOOGLE_SCOPES } = await load();
    requestCode.mockImplementation(() => {
      const config = lastConfig();
      config.callback({ code: 'google-code', state: config.state });
    });
    await expect(signInWithGoogle()).resolves.toBe('google-code');
    expect(lastConfig()).toMatchObject({
      client_id: CLIENT_ID,
      scope: GOOGLE_SCOPES,
      ux_mode: 'popup',
      select_account: true,
    });
    expect(GOOGLE_SCOPES.split(' ')).toEqual(['openid', 'email', 'profile']);
    expect(lastConfig().state).toMatch(/^[0-9a-f]{32}$/);
  });

  it('uses a new state for every sign-in', async () => {
    installGoogle();
    const { signInWithGoogle } = await load();
    requestCode.mockImplementation(() => {
      const config = lastConfig();
      config.callback({ code: 'c', state: config.state });
    });
    await signInWithGoogle();
    await signInWithGoogle();
    expect(configs[0]?.state).not.toBe(configs[1]?.state);
  });

  it('refuses a reply that does not belong to this sign-in', async () => {
    installGoogle();
    const { signInWithGoogle } = await load();
    requestCode.mockImplementation(() => {
      lastConfig().callback({ code: 'forged', state: 'someone-else' });
    });
    await expect(signInWithGoogle()).rejects.toMatchObject({ code: 'GOOGLE_STATE_MISMATCH' });
  });

  it.each([
    ['closing the pop-up', { type: 'popup_closed' }, 'SSO_CANCELLED', 400],
    ['a blocked pop-up', { type: 'popup_failed_to_open' }, 'GOOGLE_POPUP_BLOCKED', 500],
    ['another problem', { type: 'unknown' }, 'GOOGLE_ERROR', 500],
  ])('reports %s', async (_, error, code, status) => {
    installGoogle();
    const { signInWithGoogle } = await load();
    requestCode.mockImplementation(() => lastConfig().error_callback(error));
    await expect(signInWithGoogle()).rejects.toMatchObject({ code, status });
  });

  it('treats "Cancel" on Google\'s consent screen as closing the pop-up', async () => {
    installGoogle();
    const { signInWithGoogle } = await load();
    requestCode.mockImplementation(() => lastConfig().callback({ error: 'access_denied' }));
    await expect(signInWithGoogle()).rejects.toMatchObject({ code: 'SSO_CANCELLED' });
  });

  it('stops quietly when the candidate cancels while the pop-up is open', async () => {
    installGoogle();
    const { signInWithGoogle } = await load();
    const controller = new AbortController();
    requestCode.mockImplementation(() => {
      controller.abort();
      // Google answering afterwards changes nothing.
      const config = lastConfig();
      config.callback({ code: 'late', state: config.state });
    });
    await expect(signInWithGoogle(controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('reports sign-in as unavailable when this build has no Google client ID', async () => {
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_CLIENT_ID', '');
    installGoogle();
    const { signInWithGoogle } = await load();
    await expect(signInWithGoogle()).rejects.toMatchObject({ code: 'AUTH_UNAVAILABLE' });
    expect(configs).toHaveLength(0);
  });
});

describe('loading Google Identity Services', () => {
  it('adds the script once and waits for it', async () => {
    const { loadGoogleIdentity, GOOGLE_IDENTITY_SCRIPT } = await load();
    const first = loadGoogleIdentity();
    const second = loadGoogleIdentity();
    const scripts = document.head.querySelectorAll(`script[src="${GOOGLE_IDENTITY_SCRIPT}"]`);
    expect(scripts).toHaveLength(1);
    installGoogle();
    scripts[0]?.dispatchEvent(new Event('load'));
    await expect(first).resolves.toBeDefined();
    await expect(second).resolves.toBeDefined();
  });

  it('reports no connection when the script fails, and tries again next time', async () => {
    const { loadGoogleIdentity } = await load();
    const failed = loadGoogleIdentity();
    document.head.querySelector('script')?.dispatchEvent(new Event('error'));
    await expect(failed).rejects.toMatchObject({ code: 'NETWORK_ERROR', status: 0 });
    expect(document.head.querySelectorAll('script')).toHaveLength(0);

    const retry = loadGoogleIdentity();
    installGoogle();
    document.head.querySelector('script')?.dispatchEvent(new Event('load'));
    await expect(retry).resolves.toBeDefined();
  });

  it('gives up when the script never arrives', async () => {
    vi.useFakeTimers();
    const { loadGoogleIdentity } = await load();
    const pending = loadGoogleIdentity();
    const outcome = expect(pending).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    await vi.advanceTimersByTimeAsync(15_000);
    await outcome;
  });

  it('preloads only when this build has a Google client ID', async () => {
    const { preloadGoogleSignIn } = await load();
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_CLIENT_ID', '');
    preloadGoogleSignIn();
    expect(document.head.querySelectorAll('script')).toHaveLength(0);
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_CLIENT_ID', CLIENT_ID);
    preloadGoogleSignIn();
    expect(document.head.querySelectorAll('script')).toHaveLength(1);
  });
});
