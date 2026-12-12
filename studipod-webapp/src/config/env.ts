import { z } from 'zod';

/**
 * Public runtime configuration.
 *
 * Only NEXT_PUBLIC_* values belong here: they are inlined into the browser bundle at
 * build time, so they must never contain secrets. Each variable is referenced
 * explicitly because Next.js only inlines static `process.env.NAME` accesses.
 *
 * `next.config.ts` validates these during `next build`, so an image built without its
 * build arguments fails instead of shipping empty URLs.
 */
const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1']);

/**
 * Plain http/ws is allowed only for local development and CI hosts. Zod runs this check
 * even when the value already failed the URL check, so an empty or malformed value must
 * fail here quietly rather than throw: the error then names the setting.
 */
const secureUnlessLocal = (secureProtocol: 'https:' | 'wss:') => (value: string) => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === secureProtocol || LOCAL_HOSTNAMES.has(url.hostname);
};

const httpUrl = z
  .url({ protocol: /^https?$/ })
  .refine(secureUnlessLocal('https:'), 'Must use https:// outside localhost');
const socketUrl = z
  .url({ protocol: /^wss?$/ })
  .refine(secureUnlessLocal('wss:'), 'Must use wss:// outside localhost');

const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: httpUrl,
  NEXT_PUBLIC_API_URL: httpUrl,
  NEXT_PUBLIC_WS_URL: socketUrl,
  NEXT_PUBLIC_LIVEKIT_URL: socketUrl,
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

export function getPublicEnv(): PublicEnv {
  const result = publicEnvSchema.safeParse({
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
    NEXT_PUBLIC_WS_URL: process.env.NEXT_PUBLIC_WS_URL,
    NEXT_PUBLIC_LIVEKIT_URL: process.env.NEXT_PUBLIC_LIVEKIT_URL,
  });

  if (!result.success) {
    const fields = result.error.issues
      .map((issue) => `${issue.path.join('.')} (${issue.message})`)
      .join(', ');
    throw new Error(`Invalid public environment configuration: ${fields}`);
  }

  return result.data;
}

/**
 * Base URL of the REST API (including `/api/v1`), or null when this build has none.
 * Reads only NEXT_PUBLIC_API_URL, so client code can call the API without the other
 * public variables being set.
 */
export function getApiBaseUrl(): string | null {
  const value = process.env.NEXT_PUBLIC_API_URL;
  if (!value) return null;
  const result = httpUrl.safeParse(value);
  if (!result.success) {
    throw new Error(`Invalid public environment configuration: NEXT_PUBLIC_API_URL`);
  }
  return result.data.replace(/\/+$/, '');
}

/**
 * Socket.IO gateway URL (no trailing slash), or null when this build has none: the app then
 * checks for changes by polling only. Reads only NEXT_PUBLIC_WS_URL, like getApiBaseUrl.
 */
export function getRealtimeUrl(): string | null {
  const value = (process.env.NEXT_PUBLIC_WS_URL ?? '').trim();
  if (!value) return null;
  const result = socketUrl.safeParse(value);
  if (!result.success) {
    throw new Error(`Invalid public environment configuration: NEXT_PUBLIC_WS_URL`);
  }
  return result.data.replace(/\/+$/, '');
}

/**
 * Google OAuth client ID for "Continue with Google", or null when this build has none (the
 * button then reports sign-in as unavailable). Public by design: the secret stays on the API.
 */
export function getGoogleClientId(): string | null {
  const value = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? '').trim();
  return value || null;
}

/** Public Firebase web settings for Apple sign-in. Not secrets: they identify the project. */
export type FirebaseWebConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
};

/**
 * Firebase settings, or null when this build has none (Apple sign-in then reports itself
 * unavailable). Each variable is referenced explicitly for inlining.
 */
export function getFirebaseConfig(): FirebaseWebConfig | null {
  const config = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? '',
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? '',
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? '',
  };
  return Object.values(config).every(Boolean) ? config : null;
}
