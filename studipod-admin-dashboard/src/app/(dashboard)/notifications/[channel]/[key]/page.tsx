import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';

import { EditorPage } from '@/features/notification-management/components/editor/editor-page';
import { channelFromUrl } from '@/features/notification-management/lib/routes';

export const metadata: Metadata = { title: 'Edit a message' };

export default async function NotificationEditorRoute({
  params,
}: PageProps<'/notifications/[channel]/[key]'>) {
  const { channel, key } = await params;
  const messageKey = decodeURIComponent(key);
  // Email has its own editor under Settings.
  if (channel === 'email') redirect(`/settings/email-templates/${encodeURIComponent(messageKey)}`);
  const editable = channelFromUrl(channel);
  if (!editable) notFound();
  return <EditorPage channel={editable} messageKey={messageKey} />;
}
