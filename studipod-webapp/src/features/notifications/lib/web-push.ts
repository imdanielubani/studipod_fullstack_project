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
 * service reported it expired, or the worker renewed it while no page was open).
 */
export async function resyncPush(api: NotificationsApi): Promise<void> {
  const worker = await registration();
  if (!worker || Notification.permission !== 'granted') return;
  const subscription = await worker.pushManager.getSubscription();
  const body = subscription ? subscriptionBody(subscription) : null;
  if (body) await api.subscribePush(body);
}
