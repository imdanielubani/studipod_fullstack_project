import type { NotificationsApi, PushSubscriptionBody } from '../api';

/**
 * Push in this browser:
 * - `unsupported`: no service worker, Push API or notifications here (or no worker registered,
 *   as in development builds),
 * - `blocked`: the person (or the browser) refused notifications for StudiPod,
 * - `off`: allowed or not asked yet, but this browser has no subscription,
 * - `on`: subscribed.
 */
export type BrowserPushState = 'unsupported' | 'blocked' | 'off' | 'on';

/** What happened after "Turn on". */
export type TurnOnResult = 'on' | 'blocked' | 'dismissed' | 'unsupported' | 'failed';

function hasPushApis(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!hasPushApis()) return null;
  try {
    return (await navigator.serviceWorker.getRegistration()) ?? null;
  } catch {
    return null;
  }
}

export async function browserPushState(): Promise<BrowserPushState> {
  const worker = await registration();
  if (!worker) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  try {
    const subscription = await worker.pushManager.getSubscription();
    return subscription && Notification.permission === 'granted' ? 'on' : 'off';
  } catch {
    return 'off';
  }
}

/** The VAPID public key (base64url) as the bytes `pushManager.subscribe` expects. */
export function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes;
}

/** The subscription in the shape the API stores, or null when the browser left keys out. */
export function subscriptionBody(subscription: PushSubscription): PushSubscriptionBody | null {
  const json = subscription.toJSON();
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!json.endpoint || !p256dh || !auth) return null;
  return { endpoint: json.endpoint, keys: { p256dh, auth } };
}

/**
 * Asks for permission (this must follow a click), subscribes this browser with the API's
 * public key and hands the subscription to the API.
 */
export async function turnOnPush(api: NotificationsApi, publicKey: string): Promise<TurnOnResult> {
  const worker = await registration();
  if (!worker) return 'unsupported';
  const permission = await Notification.requestPermission();
  if (permission === 'denied') return 'blocked';
  if (permission !== 'granted') return 'dismissed';
  try {
    const subscription =
      (await worker.pushManager.getSubscription()) ??
      (await worker.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(publicKey),
      }));
    const body = subscriptionBody(subscription);
    if (!body) return 'failed';
    await api.subscribePush(body);
    return 'on';
  } catch {
    return 'failed';
  }
}

/**
 * What signing in did to push in this browser:
 * - `subscribed`: notifications were already allowed here, so it subscribed without asking,
 * - `hasSubscription`: it already had one (the usual start-up re-send covers it),
 * - `notAllowed`: notifications aren't allowed here (not asked yet, or blocked): nothing done,
 * - `unavailable`: the API has no push set up,
 * - `unsupported`: no service worker or Push API here,
 * - `failed`: the browser or the API refused.
 */
export type RestorePushResult =
  'subscribed' | 'hasSubscription' | 'notAllowed' | 'unavailable' | 'unsupported' | 'failed';

/**
 * After signing in: when this browser already allows StudiPod's notifications but has no
 * subscription (log out removed it), subscribes again with the API's public key and hands it
 * to the API, linked to the new session. It never asks for permission: with permission not
 * granted it does nothing. Push belongs to the browser, so this is for whoever signs in here.
 * `publicKey` is only read when a subscription is needed; null means push is off on the API.
 */
export async function restorePush(
  api: NotificationsApi,
  publicKey: () => Promise<string | null>,
): Promise<RestorePushResult> {
  const worker = await registration();
  if (!worker) return 'unsupported';
  if (Notification.permission !== 'granted') return 'notAllowed';
  try {
    if (await worker.pushManager.getSubscription()) return 'hasSubscription';
    const key = await publicKey();
    if (!key) return 'unavailable';
    const subscription = await worker.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(key),
    });
    const body = subscriptionBody(subscription);
    if (!body) return 'failed';
    await api.subscribePush(body);
    return 'subscribed';
  } catch {
    return 'failed';
  }
}

/** Stops push in this browser: the API forgets the subscription, then the browser drops it. */
export async function turnOffPush(api: NotificationsApi): Promise<void> {
  const worker = await registration();
  const subscription = await worker?.pushManager.getSubscription();
  if (!subscription) return;
  await api.unsubscribePush(subscription.endpoint);
  await subscription.unsubscribe();
}

/**
 * Hands this browser's subscription to the API again (it may have been removed after the push
 * service reported it expired, the worker renewed it while no page was open, or it was saved
 * before the API linked subscriptions to the sign-in). True when one was sent.
 */
export async function resyncPush(api: NotificationsApi): Promise<boolean> {
  const worker = await registration();
  if (!worker || Notification.permission !== 'granted') return false;
  const subscription = await worker.pushManager.getSubscription();
  const body = subscription ? subscriptionBody(subscription) : null;
  if (!body) return false;
  await api.subscribePush(body);
  return true;
}

/** This browser's push endpoint, or null without a subscription (or push APIs). */
export async function thisBrowserEndpoint(): Promise<string | null> {
  const worker = await registration();
  try {
    return (await worker?.pushManager.getSubscription())?.endpoint ?? null;
  } catch {
    return null;
  }
}

/**
 * Log out: this browser stops getting push for the account. The API forgets the
 * subscription (while the access token still works) and the browser drops it, both at once.
 * Never throws: a failure here must not keep anyone signed in.
 */
export async function forgetThisBrowserPush(api: NotificationsApi | null): Promise<void> {
  const worker = await registration();
  let subscription: PushSubscription | null = null;
  try {
    subscription = (await worker?.pushManager.getSubscription()) ?? null;
  } catch {
    subscription = null;
  }
  if (!subscription) return;
  const { endpoint } = subscription;
  await Promise.allSettled([
    api ? api.unsubscribePush(endpoint) : Promise.resolve(),
    subscription.unsubscribe(),
  ]);
}

/** This browser has no push subscription to send a test to. */
export class NoPushSubscriptionError extends Error {
  constructor() {
    super('This browser has no push subscription');
    this.name = 'NoPushSubscriptionError';
  }
}

/** Sends the test notification to this browser. Rejects with the API's error. */
export async function sendTestPush(api: NotificationsApi): Promise<{ sent: number }> {
  const endpoint = await thisBrowserEndpoint();
  if (!endpoint) throw new NoPushSubscriptionError();
  return api.sendTestPush(endpoint);
}

/**
 * Where the service worker finds the API's public key when the browser renews a subscription
 * (`pushsubscriptionchange`) while no page is open. The key is public; nothing else is kept.
 */
export const PUSH_KEY_CACHE = 'studipod-push';
export const PUSH_KEY_PATH = '/__studipod/push-public-key';

export async function rememberPushKey(publicKey: string): Promise<void> {
  try {
    if (typeof caches === 'undefined') return;
    const cache = await caches.open(PUSH_KEY_CACHE);
    await cache.put(
      PUSH_KEY_PATH,
      new Response(publicKey, { headers: { 'content-type': 'text/plain' } }),
    );
  } catch {
    // Storage blocked: the worker then reuses the key of the subscription it replaces.
  }
}
