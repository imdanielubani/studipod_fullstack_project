/**
 * Studipod service worker.
 *
 * Built by `serwist build` (serwist.config.mjs) into public/sw.js. Rules:
 *
 * - Only same-origin, public, content-hashed or static assets are cached.
 * - Page navigations always go to the network; when it is unreachable the precached
 *   offline page is shown. Authenticated pages are never served from a cache.
 * - API, WebSocket, LiveKit, file-storage and payment traffic is cross-origin and is
 *   not handled here at all, so it always goes straight to the network.
 *
 * See docs/pwa/caching-strategy.md before adding a rule.
 */
import type { PrecacheEntry, SerwistGlobalConfig } from 'serwist';
import {
  CacheFirst,
  CacheableResponsePlugin,
  ExpirationPlugin,
  NetworkOnly,
  Serwist,
  StaleWhileRevalidate,
} from 'serwist';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const OFFLINE_URL = '/offline.html';
const DAY_IN_SECONDS = 60 * 60 * 24;

/**
 * Registered as `/sw.js?dev` by `pnpm dev:pwa`: the development server's code files keep
 * the same names between edits, so they are never cached (push and install still work).
 */
const isDevelopmentWorker = new URL(self.location.href).searchParams.has('dev');

const isSameOriginGet = (request: Request, url: URL): boolean =>
  request.method === 'GET' && url.origin === self.location.origin;

const okResponsesOnly = new CacheableResponsePlugin({ statuses: [200] });

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  disableDevLogs: true,
  runtimeCaching: [
    {
      // Content-hashed Next.js build output: safe to keep until it expires. Never in
      // development, where the same file name carries new code after every edit.
      matcher: ({ request, url }) =>
        !isDevelopmentWorker &&
        isSameOriginGet(request, url) &&
        url.pathname.startsWith('/_next/static/'),
      handler: new CacheFirst({
        cacheName: 'next-static',
        plugins: [
          okResponsesOnly,
          new ExpirationPlugin({ maxEntries: 300, maxAgeSeconds: 30 * DAY_IN_SECONDS }),
        ],
      }),
    },
    {
      // Public files shipped in /public (icons, brand images, fonts).
      matcher: ({ request, url }) =>
        isSameOriginGet(request, url) && /^\/(icons|images|fonts)\//.test(url.pathname),
      handler: new StaleWhileRevalidate({
        cacheName: 'public-assets',
        plugins: [
          okResponsesOnly,
          new ExpirationPlugin({ maxEntries: 100, maxAgeSeconds: 30 * DAY_IN_SECONDS }),
        ],
      }),
    },
    {
      // Pages: network only, never cached.
      matcher: ({ request }) => request.mode === 'navigate',
      handler: new NetworkOnly(),
    },
  ],
  fallbacks: {
    entries: [{ url: OFFLINE_URL, matcher: ({ request }) => request.mode === 'navigate' }],
  },
});

serwist.addEventListeners();

// Web Push (docs/pwa/push-notifications.md). A payload carries a title, a short body that is
// safe on a lock screen and a path inside the app; nothing else is trusted from it.

const NOTIFICATIONS_PATH = '/notifications';
const PUSH_ICON = '/icons/icon-192.png';
/** Android's status bar and the notification's corner: the mark in white on transparent. */
const PUSH_BADGE = '/icons/badge-96.png';
const TITLE_MAX = 50;
const BODY_MAX = 120;

type PushMessage = { title: string; body: string; href: string; tag?: string };

/** Only a path on this site: anything else opens Notifications. */
function safePath(value: unknown): string {
  return typeof value === 'string' &&
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.includes('\\')
    ? value
    : NOTIFICATIONS_PATH;
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

function readPush(data: PushMessageData | null): PushMessage | null {
  if (!data) return null;
  let raw: unknown;
  try {
    raw = data.json();
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null) return null;
  const fields = raw as Record<string, unknown>;
  const nested =
    typeof fields.data === 'object' && fields.data !== null
      ? (fields.data as Record<string, unknown>)
      : {};
  const title = text(fields.title, TITLE_MAX);
  if (!title) return null;
  return {
    title,
    body: text(fields.body, BODY_MAX),
    href: safePath(fields.href ?? fields.url ?? nested.href),
    ...(typeof fields.tag === 'string' ? { tag: fields.tag } : {}),
  };
}

self.addEventListener('push', (event) => {
  const message = readPush(event.data);
  if (!message) return;
  event.waitUntil(
    self.registration.showNotification(message.title, {
      body: message.body,
      icon: PUSH_ICON,
      badge: PUSH_BADGE,
      data: { href: message.href },
      ...(message.tag ? { tag: message.tag } : {}),
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data: unknown = event.notification.data;
  const href = safePath(
    typeof data === 'object' && data !== null ? (data as { href?: unknown }).href : undefined,
  );
  const target = new URL(href, self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      // An open StudiPod window goes to the page; else a new one opens.
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (open) {
        try {
          const focused = await open.focus();
          if (focused.url !== target) await focused.navigate(target);
          return;
        } catch {
          // A window this worker doesn't control can't be moved: open a new one instead.
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
