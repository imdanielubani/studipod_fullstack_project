import type { Route } from 'next';

import type { Channel, EditableChannel } from '../api/contract';

/** Push and in-app messages in the address bar: /notifications/push/…, /notifications/in-app/…. */
const URL_CHANNELS: Record<EditableChannel, string> = { push: 'push', inApp: 'in-app' };

export function channelFromUrl(segment: string): EditableChannel | null {
  if (segment === 'push') return 'push';
  if (segment === 'in-app') return 'inApp';
  return null;
}

/** Where a message is edited: email keeps its own editor under Settings › Email templates. */
export function editHref(channel: Channel, key: string): Route {
  if (channel === 'email') return `/settings/email-templates/${encodeURIComponent(key)}` as Route;
  return `/notifications/${URL_CHANNELS[channel]}/${encodeURIComponent(key)}` as Route;
}

export const templatesHref = (channel: Channel) =>
  (channel === 'email' ? '/notifications' : `/notifications?channel=${channel}`) as Route;
