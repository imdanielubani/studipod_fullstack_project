'use client';

import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

import { useMessagesStore } from '../lib/messages-store';
import { titleOf } from '../lib/sample-messages';

/** "Grace Hopper · Messages · StudiPod": the browser tab of an open conversation. */
export function conversationTabTitle(name: string, section: string, app: string): string {
  const trimmed = name.trim();
  return trimmed ? `${trimmed} · ${section} · ${app}` : `${section} · ${app}`;
}

/**
 * Names the browser tab after the person (or group) of the open conversation once Messages
 * has loaded it from the API. Until then the tab reads "Messages". Renders nothing.
 */
export function ConversationTabTitle({ conversationId }: { conversationId: string }) {
  const t = useTranslations('Messages');
  const app = useTranslations('Metadata')('applicationName');
  const name = useMessagesStore((state) => {
    const conversation = state.conversations.find((entry) => entry.id === conversationId);
    return conversation ? titleOf(conversation) : '';
  });
  const section = t('metaTitle');

  useEffect(() => {
    const title = conversationTabTitle(name, section, app);
    document.title = title;
    // Next.js sets the page's own title after navigating; put the name back if it does.
    const head = document.querySelector('head');
    if (!head) return undefined;
    const observer = new MutationObserver(() => {
      if (document.title !== title) document.title = title;
    });
    observer.observe(head, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, [name, section, app]);

  return null;
}
