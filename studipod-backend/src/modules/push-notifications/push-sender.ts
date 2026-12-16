import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { pushConfig } from '../../config/push.config';

/** The parts of the web-push library this module uses (replaced by a fake in tests). */
export interface WebPushClient {
  sendNotification(
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload: string,
    options: {
      vapidDetails: { subject: string; publicKey: string; privateKey: string };
      TTL: number;
      urgency?: 'very-low' | 'low' | 'normal' | 'high';
    },
  ): Promise<{ statusCode: number }>;
}

export const WEB_PUSH_CLIENT = Symbol('WEB_PUSH_CLIENT');

export interface PushTarget {
  readonly endpoint: string;
  readonly p256dh: string;
  readonly auth: string;
}

/** A button on the notification: it only opens a page of the webapp (the worker holds no token). */
export interface PushAction {
  /** reply | join | view: the webapp's service worker gives each its label. */
  readonly action: PushActionKind;
  /** A path on the webapp, e.g. `/messages/<id>`. */
  readonly href: string;
}

export const PUSH_ACTION_KINDS = ['reply', 'join', 'view'] as const;
export type PushActionKind = (typeof PUSH_ACTION_KINDS)[number];

/**
 * What the service worker receives: the words, the path to open, and optionally the unread
 * count for the app icon's badge and buttons that open a page. Nothing else personal.
 */
export interface PushPayload {
  readonly title: string;
  readonly body: string;
  readonly href: string;
  readonly tag: string;
  /** Unread in-app notifications, for the number on the installed app's icon. */
  readonly badgeCount?: number;
  readonly actions?: readonly PushAction[];
}

export type PushResult = 'sent' | 'gone';

/** Push services keep a message this long for an offline browser. */
const TTL_SECONDS = 24 * 3600;

/** A push service answered with an error other than "subscription gone". */
export class PushProviderError extends Error {
  constructor(readonly statusCode: number | null) {
    super(`The push service answered ${statusCode ?? 'with no status'}`);
    this.name = 'PushProviderError';
  }
}

/**
 * Web Push with VAPID keys (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT). Without the
 * keys push is "not set up": the webapp hides the switch and deliveries are skipped.
 */
@Injectable()
export class PushSender {
  constructor(
    @Inject(pushConfig.KEY) private readonly config: ConfigType<typeof pushConfig>,
    @Inject(WEB_PUSH_CLIENT) private readonly client: WebPushClient,
  ) {}

  isAvailable(): boolean {
    return Boolean(
      this.config.vapidPublicKey && this.config.vapidPrivateKey && this.config.vapidSubject,
    );
  }

  /** The public key the browser subscribes with, or null when push isn't set up. */
  publicKey(): string | null {
    return this.isAvailable() ? this.config.vapidPublicKey : null;
  }

  /** "gone" when the push service says the subscription no longer exists (404 or 410). */
  async send(target: PushTarget, payload: PushPayload): Promise<PushResult> {
    if (!this.isAvailable()) throw new Error('Web Push is not set up');
    try {
      await this.client.sendNotification(
        { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
        JSON.stringify(payload),
        {
          vapidDetails: {
            subject: this.config.vapidSubject,
            publicKey: this.config.vapidPublicKey,
            privateKey: this.config.vapidPrivateKey,
          },
          TTL: TTL_SECONDS,
          urgency: 'normal',
        },
      );
      return 'sent';
    } catch (error: unknown) {
      const statusCode =
        typeof error === 'object' && error !== null && 'statusCode' in error
          ? Number(error.statusCode)
          : null;
      if (statusCode === 404 || statusCode === 410) return 'gone';
      throw new PushProviderError(Number.isFinite(statusCode) ? statusCode : null);
    }
  }
}
