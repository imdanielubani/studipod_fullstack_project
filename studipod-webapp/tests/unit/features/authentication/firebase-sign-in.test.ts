import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const firebase = vi.hoisted(() => ({
  signInWithPopup: vi.fn(),
  signOut: vi.fn(() => Promise.resolve()),
  setPersistence: vi.fn(() => Promise.resolve()),
  setCustomParameters: vi.fn(),
  addScope: vi.fn(),
  providerIds: [] as string[],
}));

vi.mock('firebase/app', () => ({
  getApps: () => [],
  initializeApp: (config: unknown, name: string) => ({ config, name }),
}));

vi.mock('firebase/auth', () => {
  class GoogleAuthProvider {
    constructor() {
      firebase.providerIds.push('google.com');
    }
    setCustomParameters = firebase.setCustomParameters;
    addScope = firebase.addScope;
  }
  class OAuthProvider {
    constructor(id: string) {
      firebase.providerIds.push(id);
    }
    addScope = firebase.addScope;
  }
  return {
    getAuth: () => ({}),
    inMemoryPersistence: 'memory',
    setPersistence: firebase.setPersistence,
    signInWithPopup: firebase.signInWithPopup,
    signOut: firebase.signOut,
    GoogleAuthProvider,
    OAuthProvider,
  };
});

const FIREBASE_ENV = {
  NEXT_PUBLIC_FIREBASE_API_KEY: 'public-key',
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: 'studipod-test.firebaseapp.com',
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'studipod-test',
  NEXT_PUBLIC_FIREBASE_APP_ID: '1:123:web:abc',
};

async function signIn(provider: 'google' | 'apple', signal?: AbortSignal) {
  const { signInWithFirebase } = await import('@/features/authentication/api/firebase-sign-in');
  return signInWithFirebase(provider, signal);
}

beforeEach(() => {
  for (const [name, value] of Object.entries(FIREBASE_ENV)) vi.stubEnv(name, value);
  firebase.signInWithPopup.mockReset();
  firebase.signOut.mockClear();
  firebase.addScope.mockClear();
  firebase.providerIds.length = 0;
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('signInWithFirebase', () => {
  it('returns the Firebase ID token and keeps no Firebase session', async () => {
    firebase.signInWithPopup.mockResolvedValue({
      user: { getIdToken: () => Promise.resolve('id-token') },
    });
    await expect(signIn('google')).resolves.toBe('id-token');
    expect(firebase.providerIds).toEqual(['google.com']);
    expect(firebase.setPersistence).toHaveBeenCalledWith(expect.anything(), 'memory');
    expect(firebase.signOut).toHaveBeenCalledTimes(1);
  });

  it('asks Google for the email, which the API needs to find the account', async () => {
    firebase.signInWithPopup.mockResolvedValue({
      user: { getIdToken: () => Promise.resolve('google-token') },
    });
    await expect(signIn('google')).resolves.toBe('google-token');
    expect(firebase.addScope).toHaveBeenCalledWith('email');
    expect(firebase.addScope).toHaveBeenCalledWith('profile');
    expect(firebase.setCustomParameters).toHaveBeenCalledWith({ prompt: 'select_account' });
  });

  it('asks Apple for the email and name', async () => {
    firebase.signInWithPopup.mockResolvedValue({
      user: { getIdToken: () => Promise.resolve('apple-token') },
    });
    await expect(signIn('apple')).resolves.toBe('apple-token');
    expect(firebase.providerIds).toEqual(['apple.com']);
    expect(firebase.addScope).toHaveBeenCalledWith('email');
    expect(firebase.addScope).toHaveBeenCalledWith('name');
  });

  it.each([
    ['auth/popup-closed-by-user', 'SSO_CANCELLED', 400],
    ['auth/cancelled-popup-request', 'SSO_CANCELLED', 400],
    ['auth/network-request-failed', 'NETWORK_ERROR', 0],
    ['auth/popup-blocked', 'auth/popup-blocked', 500],
  ])('reports %s as %s', async (firebaseCode, code, status) => {
    firebase.signInWithPopup.mockRejectedValue({ code: firebaseCode });
    await expect(signIn('google')).rejects.toMatchObject({ code, status });
    expect(firebase.signOut).toHaveBeenCalled();
  });

  it('stops quietly when the candidate cancelled while the pop-up was open', async () => {
    const controller = new AbortController();
    firebase.signInWithPopup.mockImplementation(() => {
      controller.abort();
      return Promise.resolve({ user: { getIdToken: () => Promise.resolve('late') } });
    });
    await expect(signIn('google', controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('reports sign-in as unavailable when Firebase is not set up', async () => {
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_API_KEY', '');
    await expect(signIn('google')).rejects.toMatchObject({ code: 'AUTH_UNAVAILABLE' });
    expect(firebase.signInWithPopup).not.toHaveBeenCalled();
  });
});
