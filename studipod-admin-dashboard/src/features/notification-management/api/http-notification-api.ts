import type { z } from 'zod';

import type { HttpClient } from '@/services/http/http-client';

import {
  NOTIFICATION_ENDPOINTS as E,
  announcementChallengeSchema,
  announcementPageSchema,
  announcementSchema,
  audienceCountSchema,
  audienceOptionsSchema,
  deliveryDetailSchema,
  deliveryPageSchema,
  deliveryRowSchema,
  reminderRulesSchema,
  templateDetailSchema,
  templatePageSchema,
  testResultSchema,
  type NotificationApi,
} from './contract';

type Method = 'GET' | 'POST' | 'PUT';

/** NotificationApi backed by the StudiPod REST API. Every call carries the access token. */
export function createHttpNotificationApi(http: HttpClient): NotificationApi {
  const call = <T extends z.ZodType>(
    path: string,
    schema: T,
    method: Method = 'GET',
    body?: unknown,
  ) => http.request(path, { method, authenticated: true, body, schema });
  const send = async (path: string, body?: unknown) => {
    await http.request(path, { method: 'POST', authenticated: true, body });
  };

  return {
    listTemplates: (query) => call(E.templates(query), templatePageSchema),
    getTemplate: (channel, key) => call(E.template(channel, key), templateDetailSchema),
    publishTemplate: (channel, key, input) =>
      call(E.template(channel, key), templateDetailSchema, 'PUT', input),
    turnOff: (channel, key, reason) => send(E.turnOff(channel, key), { reason }),
    turnOn: (channel, key, reason) => send(E.turnOn(channel, key), reason ? { reason } : {}),
    sendTest: (channel, key) => call(E.test(channel, key), testResultSchema, 'POST'),
    listDeliveries: (query) => call(E.deliveries(query), deliveryPageSchema),
    getDelivery: (id) => call(E.delivery(id), deliveryDetailSchema),
    sendAgain: (id) => call(E.sendAgain(id), deliveryRowSchema, 'POST'),
    getReminderRules: () => call(E.reminderRules, reminderRulesSchema),
    saveReminderRule: (key, settings, reason) =>
      call(
        E.reminderRule(key),
        reminderRulesSchema,
        'PUT',
        reason ? { settings, reason } : { settings },
      ),
    listAnnouncements: (page) => call(E.announcements(page), announcementPageSchema),
    startAnnouncement: ({ audience, scheduledAt, ...words }) =>
      call(E.startAnnouncement, announcementChallengeSchema, 'POST', {
        ...words,
        audience: {
          countries: [...audience.countries],
          exams: [...audience.exams],
          verifiedOnly: audience.verifiedOnly,
        },
        ...(scheduledAt ? { scheduledAt } : {}),
      }),
    resendAnnouncementCode: (challengeId) =>
      call(E.resendAnnouncementCode(challengeId), announcementChallengeSchema, 'POST'),
    confirmAnnouncement: (challengeId, code) =>
      call(E.confirmAnnouncement(challengeId), announcementSchema, 'POST', { code }),
    getAudienceOptions: () => call(E.audienceOptions, audienceOptionsSchema),
    countAudience: async (filter) =>
      (await call(E.audienceCount(filter), audienceCountSchema)).count,
    cancelAnnouncement: (id) => call(E.cancelAnnouncement(id), announcementSchema, 'POST'),
  };
}
