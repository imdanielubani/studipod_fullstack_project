import { Module } from '@nestjs/common';
import { PushSender, WEB_PUSH_CLIENT, type WebPushClient } from './push-sender';
import { PushSubscriptionsService } from './push-subscriptions.service';

/**
 * The web-push library, loaded on first use (it ships as an ES module; the API never loads
 * it while push isn't set up).
 */
export const lazyWebPushClient: WebPushClient = {
  async sendNotification(subscription, payload, options) {
    const webPush = await import('web-push');
    return webPush.sendNotification(subscription, payload, options);
  },
};

/** Web Push: browser subscriptions and sending. FCM (mobile) isn't part of this yet. */
@Module({
  providers: [
    { provide: WEB_PUSH_CLIENT, useValue: lazyWebPushClient },
    PushSender,
    PushSubscriptionsService,
  ],
  exports: [PushSender, PushSubscriptionsService],
})
export class PushNotificationsModule {}
