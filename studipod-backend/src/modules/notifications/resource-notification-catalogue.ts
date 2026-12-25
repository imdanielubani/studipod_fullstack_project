import type { CatalogueEntry } from './notification-catalogue';

// Resource library: the StudiPod team added a study document for one of your exams (or for
// their whole category). Sent by the worker in batches (ResourceFanout). Part of
// NOTIFICATION_CATALOGUE; kept here so the main catalogue stays readable. Type-only
// imports: no import cycle at runtime.

export const RESOURCE_NOTIFICATIONS: readonly CatalogueEntry[] = [
  {
    key: 'resource.added',
    group: 'resources',
    channels: ['inApp', 'push', 'email'],
    isAlwaysOn: false,
    name: 'New resource for your exam',
    sentWhen:
      'The StudiPod team adds a resource to the Resource library for an exam in My exams, or for the whole category of one. Email is off until you turn it on.',
    emailTemplate: 'candidate.new-resource',
    defaults: {
      inApp: {
        title: 'New resource for {{examName}}',
        body: '{{resourceTitle}} is in the Resource library.',
      },
      push: {
        title: 'New resource for {{examName}}',
        body: '{{resourceTitle}} is in the Resource library.',
      },
    },
    fallbackBody: 'Open the Resource library to see it.',
  },
];

/** The resource's page in the library. */
export function resourceHrefFor(
  key: string,
  data: Readonly<Record<string, unknown>>,
): string | null {
  if (key !== 'resource.added') return null;
  return typeof data.resourceId === 'string' ? `/resources/${data.resourceId}` : '/resources';
}
