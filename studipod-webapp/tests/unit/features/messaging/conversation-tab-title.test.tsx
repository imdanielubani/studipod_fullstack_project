import { act, render } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  ConversationTabTitle,
  conversationTabTitle,
} from '@/features/messaging/components/conversation-tab-title';
import { mapConversations } from '@/features/messaging/lib/message-mapper';
import { useMessagesStore } from '@/features/messaging/lib/messages-store';
import { messages } from '@/i18n/messages';

import { conversationView } from './message-fixtures';

const renderTitle = (id: string) =>
  render(
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      <ConversationTabTitle conversationId={id} />
    </NextIntlClientProvider>,
  );

beforeEach(() => {
  useMessagesStore.setState({ conversations: [] });
  document.title = 'Messages · StudiPod';
});

describe('conversationTabTitle', () => {
  it('names the person, or falls back to Messages', () => {
    expect(conversationTabTitle('Sarah Kingsley', 'Messages', 'StudiPod')).toBe(
      'Sarah Kingsley · Messages · StudiPod',
    );
    expect(conversationTabTitle('  ', 'Messages', 'StudiPod')).toBe('Messages · StudiPod');
  });
});

describe('ConversationTabTitle', () => {
  it('reads Messages while loading, then the full name from the API', () => {
    renderTitle('c-1');
    expect(document.title).toBe('Messages · StudiPod');
    act(() => {
      useMessagesStore.setState({
        conversations: mapConversations([conversationView()], [], new Set()),
      });
    });
    expect(document.title).toBe('Sarah Kingsley · Messages · StudiPod');
  });

  it('uses the group name for a group chat', () => {
    act(() => {
      useMessagesStore.setState({
        conversations: mapConversations(
          [
            conversationView({
              id: 'c-2',
              kind: 'group',
              partner: null,
              group: {
                id: 'g-1',
                name: 'FRCA Primary study group',
                initials: 'FP',
                memberCount: 4,
                myRole: 'member',
                status: 'active',
              },
            }),
          ],
          [],
          new Set(),
        ),
      });
    });
    renderTitle('c-2');
    expect(document.title).toBe('FRCA Primary study group · Messages · StudiPod');
  });
});
