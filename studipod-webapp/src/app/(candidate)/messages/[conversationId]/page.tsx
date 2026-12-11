import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { SAMPLE_CONVERSATIONS, titleOf } from '@/features/messaging/lib/sample-messages';

type ConversationPageProps = { params: Promise<{ conversationId: string }> };

export async function generateMetadata({ params }: ConversationPageProps): Promise<Metadata> {
  const { conversationId } = await params;
  const t = await getTranslations('Messages');
  const conversation = SAMPLE_CONVERSATIONS.find((entry) => entry.id === conversationId);
  return { title: conversation ? `${titleOf(conversation)} · ${t('metaTitle')}` : t('metaTitle') };
}

/** The conversation is drawn by the Messages layout, beside the list (full-screen on phones). */
export default function ConversationPage() {
  return null;
}
