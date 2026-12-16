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
// safe on a lock screen, a path inside the app, the unread count for the app icon and buttons
// that open a path; nothing else is trusted from it. The worker holds no token and never calls
// the API: every button only opens a page of this site.

const NOTIFICATIONS_PATH = '/notifications';
const PUSH_ICON = '/icons/icon-192.png';
/** Android's status bar and the notification's corner: the mark in white on transparent. */
const PUSH_BADGE = '/icons/badge-96.png';
const TITLE_MAX = 50;
const BODY_MAX = 120;
const BADGE_MAX = 99;
/** Browsers show at most two buttons; StudiPod sends one. */
const ACTIONS_MAX = 2;
/** Where the app keeps the API's public key for renewing a subscription (web-push.ts). */
const PUSH_KEY_CACHE = 'studipod-push';
const PUSH_KEY_PATH = '/__studipod/push-public-key';

/** The buttons the worker knows, with their words (the app is in British English). */
const ACTION_LABELS = { reply: 'Reply', join: 'Join', view: 'View' } as const;
type ActionKind = keyof typeof ACTION_LABELS;
type PushButton = { action: ActionKind; href: string };

type PushMessage = {
  title: string;
  body: string;
  href: string;
  tag?: string;
  badgeCount: number | null;
  actions: PushButton[];
};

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

function badgeCountOf(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
    ? Math.min(value, BADGE_MAX)
    : null;
}

function isActionKind(value: unknown): value is ActionKind {
  return typeof value === 'string' && Object.hasOwn(ACTION_LABELS, value);
}

/** Known buttons with a same-site path; anything else is dropped. */
function buttonsOf(value: unknown): PushButton[] {
  if (!Array.isArray(value)) return [];
  const buttons: PushButton[] = [];
  for (const item of value) {
    if (typeof item !== 'object' || item === null) continue;
    const { action, href } = item as Record<string, unknown>;
    if (!isActionKind(action) || typeof href !== 'string') continue;
    if (safePath(href) !== href) continue;
    buttons.push({ action, href });
    if (buttons.length === ACTIONS_MAX) break;
  }
  return buttons;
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
    badgeCount: badgeCountOf(fields.badgeCount),
    actions: buttonsOf(fields.actions),
  };
}

/** The number on the app icon, where the browser has one (Badging API). */
async function setBadge(count: number | null): Promise<void> {
  if (count === null) return;
  const nav = self.navigator as WorkerNavigator & {
    setAppBadge?: (contents?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (count === 0) await nav.clearAppBadge?.();
    else await nav.setAppBadge?.(count);
  } catch {
    // Not allowed here: the app sets it again when it opens.
  }
}

/** A StudiPod window someone is looking at right now: the app shows its own pop-up. */
async function hasVisibleWindow(): Promise<boolean> {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  return windows.some(
    (client) =>
      new URL(client.url).origin === self.location.origin &&
      client.focused &&
      client.visibilityState === 'visible',
  );
}

/**
 * Safari (WebKit) ends a subscription that receives push without showing a notification, so
 * there it is shown and closed straight away; other browsers allow skipping it while the site
 * is on screen.
 */
const mustShowEveryPush = (() => {
  const agent = self.navigator.userAgent;
  return /AppleWebKit/.test(agent) && !/Chrome|Chromium|CriOS|Edg|OPR|Android/.test(agent);
})();

async function showPush(message: PushMessage): Promise<void> {
  await setBadge(message.badgeCount);
  const isOnScreen = await hasVisibleWindow();
  if (isOnScreen && !mustShowEveryPush) return;
  const tag = message.tag ?? `studipod-${Date.now()}`;
  await self.registration.showNotification(message.title, {
    body: message.body,
    icon: PUSH_ICON,
    badge: PUSH_BADGE,
    tag,
    data: { href: message.href, actions: message.actions },
    ...(message.actions.length > 0
      ? {
          actions: message.actions.map(({ action }) => ({
            action,
            title: ACTION_LABELS[action],
          })),
        }
      : {}),
  } as NotificationOptions);
  if (!isOnScreen) return;
  const shown = await self.registration.getNotifications({ tag });
  for (const notification of shown) notification.close();
}

self.addEventListener('push', (event) => {
  const message = readPush(event.data);
  if (!message) return;
  event.waitUntil(showPush(message));
});

/** The path a click opens: the button's own, else the notification's. */
function clickTarget(data: unknown, action: string): string {
  const fields = typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
  const button = action ? buttonsOf(fields.actions).find((item) => item.action === action) : null;
  return safePath(button?.href ?? fields.href);
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const href = clickTarget(event.notification.data, event.action);
  const target = new URL(href, self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const ours = windows.filter((client) => new URL(client.url).origin === self.location.origin);
      // The window in front first, then any StudiPod window; else a new one opens.
      const open = ours.find((client) => client.focused) ?? ours[0];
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

/** The public key the app last subscribed with, if it kept one. */
async function storedPushKey(): Promise<string | null> {
  try {
    const cache = await caches.open(PUSH_KEY_CACHE);
    const response = await cache.match(PUSH_KEY_PATH);
    const key = response ? (await response.text()).trim() : '';
    return /^[A-Za-z0-9_-]{40,200}$/.test(key) ? key : null;
  } catch {
    return null;
  }
}

/** The base64url VAPID key as bytes. */
function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64Url.length % 4)) % 4);
  const raw = atob((base64Url + padding).replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes;
}

type SubscriptionChange = ExtendableEvent & {
  oldSubscription?: PushSubscription | null;
  newSubscription?: PushSubscription | null;
};

/**
 * The browser renewed or dropped this subscription (keys rotated, or it expired). Without a
 * new one, subscribe again with the same key. The worker can't tell the API (it holds no
 * token): open windows are asked to send it now, and the app sends it on its next start too.
 */
self.addEventListener('pushsubscriptionchange', (rawEvent) => {
  const event = rawEvent as SubscriptionChange;
  event.waitUntil(
    (async () => {
      if (!event.newSubscription) {
        const oldKey = event.oldSubscription?.options.applicationServerKey ?? null;
        const stored = oldKey ? null : await storedPushKey();
        const applicationServerKey = oldKey ?? (stored ? keyBytes(stored) : null);
        if (!applicationServerKey) return;
        try {
          await self.registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey,
          });
        } catch {
          return;
        }
      }
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) client.postMessage({ type: 'studipod:push-renewed' });
    })(),
  );
});
