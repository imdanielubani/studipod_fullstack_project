import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { ConversationTabTitle } from '@/features/messaging/components/conversation-tab-title';

type ConversationPageProps = { params: Promise<{ conversationId: string }> };

/** "Messages" until the conversation loads; then the tab shows the person's or group's name. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Messages');
  return { title: t('metaTitle') };
}

/** The conversation is drawn by the Messages layout, beside the list (full-screen on phones). */
export default async function ConversationPage({ params }: ConversationPageProps) {
  const { conversationId } = await params;
  return <ConversationTabTitle conversationId={conversationId} />;
}
