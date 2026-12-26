import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createSampleStoriesApi } from '../../../support/mocks/feed/sample-stories-api';
import { resetStoriesApi } from '@/features/feed/api/stories';
import { SENT_MS } from '@/features/feed/components/stories/story-reply-bar';
import { StoryViewerOverlay } from '@/features/feed/components/stories/story-viewer';
import { ME_ID } from '../../../support/fixtures/feed/sample-feed';
import { useStoryUi } from '@/features/feed/lib/story-ui-store';
import type { StoryReplyView } from '@/features/messaging/api';
import { createMockMessagesApi } from '../../../support/mocks/messaging/mock-messages-api';
import { TextBodyWithPost } from '@/features/messaging/components/feed-chat-parts';
import { isEmojiOnly } from '@/features/messaging/components/story-reply-preview';
import { mapMessages } from '@/features/messaging/lib/message-mapper';
import { useMessagesStore } from '@/features/messaging/lib/messages-store';
import { previewOf, type Conversation } from '@/features/messaging/lib/message-model';
import { messages } from '@/i18n/messages';
import { seedSampleFeed } from '../../../support/fixtures/feed/sample-feed';

const notifyError = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: vi.fn(),
    error: (content: unknown) => notifyError(content),
    info: vi.fn(),
    warning: vi.fn(),
    dismiss: vi.fn(),
  },
}));

// Story replies go to the Messages API; the tests see what was sent.
const replyToStory = vi.hoisted(() => vi.fn());
vi.mock('@/features/messaging/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadMessagesApi: () => Promise.resolve({ replyToStory }),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/feed',
  useSearchParams: () => new URLSearchParams(),
}));

const viewer = messages.Feed.Stories.viewer;
const chat = messages.Messages.storyReply;
const INITIAL_MESSAGES = useMessagesStore.getState();

function wrap(children: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

/** Opens Chidi's two sample stories (Chidi is your sample chat "chidi"). */
async function openChidi() {
  resetStoriesApi(createSampleStoriesApi());
  wrap(<StoryViewerOverlay />);
  act(() => useStoryUi.getState().openViewer(['chidi-okafor'], 'chidi-okafor'));
  await screen.findByText('Story 1 of 2');
}

const field = () => screen.getByRole('textbox', { name: 'Reply to Chidi Okafor’s story' });

beforeEach(() => {
  seedSampleFeed();
  useMessagesStore.setState(INITIAL_MESSAGES, true);
  replyToStory.mockReset();
  replyToStory.mockResolvedValue({ conversationId: 'chidi' });
  useStoryUi.setState({ overlay: null });
  notifyError.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  resetStoriesApi();
});

describe('Story reply box', () => {
  it('shows quick reactions and a reply field on a partner’s story, never focusing itself', async () => {
    await openChidi();
    expect(field()).toBeTruthy();
    expect(document.activeElement).not.toBe(field());
    expect(screen.getByRole('list', { name: viewer.reactionsLabel })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'React with 🔥' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Message/ })).toBeNull();
  });

  it('isn’t shown on your own story', async () => {
    resetStoriesApi(
      createSampleStoriesApi([
        {
          id: 'mine-1',
          ownerId: ME_ID,
          kind: 'photo',
          url: '/mine.jpg',
          posterUrl: null,
          width: null,
          height: null,
          durationSeconds: null,
          text: 'Revision day',
          postedAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
        },
      ]),
    );
    wrap(<StoryViewerOverlay />);
    act(() => useStoryUi.getState().openViewer([ME_ID], ME_ID));
    await screen.findByText('Revision day');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('list', { name: viewer.reactionsLabel })).toBeNull();
    expect(screen.getByRole('button', { name: /No views yet/ })).toBeTruthy();
  });

  it('holds the story still while typing, sends the text with the story, says Sent and plays on', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await openChidi();
    fireEvent.focus(field());
    fireEvent.change(field(), { target: { value: 'Good luck tonight!' } });
    act(() => vi.advanceTimersByTime(6000));
    expect(screen.getByText('Story 1 of 2')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: viewer.replySend }));
    expect(await screen.findByRole('status')).toHaveProperty('textContent', viewer.replySent);
    expect(replyToStory).toHaveBeenCalledWith('story-chidi-1', 'Good luck tonight!');
    expect((field() as HTMLInputElement).value).toBe('');
    fireEvent.blur(field());

    // "Sent" goes, then the story runs again and moves on after five seconds.
    act(() => vi.advanceTimersByTime(SENT_MS + 100));
    expect(screen.queryByText(viewer.replySent)).toBeNull();
    act(() => vi.advanceTimersByTime(5200));
    expect(screen.getByText('Story 2 of 2')).toBeTruthy();
  });

  it('sends a quick reaction as the reply', async () => {
    await openChidi();
    fireEvent.click(screen.getByRole('button', { name: 'React with 🔥' }));
    await screen.findByText(viewer.replySent);
    expect(replyToStory).toHaveBeenCalledWith('story-chidi-1', '🔥');
  });

  it('keeps story keys out of the field: typing an arrow doesn’t change story', async () => {
    await openChidi();
    fireEvent.keyDown(field(), { key: 'ArrowRight' });
    expect(screen.getByText('Story 1 of 2')).toBeTruthy();
  });

  it('sits on top of the on-screen keyboard and goes back down when it closes', async () => {
    const listeners = new Map<string, () => void>();
    const visual = {
      height: window.innerHeight,
      offsetTop: 0,
      addEventListener: (type: string, listener: () => void) => listeners.set(type, listener),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal('visualViewport', visual);
    try {
      await openChidi();
      const bar = screen.getByTestId('story-reply-bar');
      expect(bar.style.transform).toBe('');
      visual.height = window.innerHeight - 320;
      act(() => listeners.get('resize')?.());
      expect(bar.style.transform).toBe('translateY(-320px)');
      // The page scrolled a little under the keyboard: still on its top edge.
      visual.offsetTop = 20;
      act(() => listeners.get('scroll')?.());
      expect(bar.style.transform).toBe('translateY(-300px)');
      visual.height = window.innerHeight;
      visual.offsetTop = 0;
      act(() => listeners.get('resize')?.());
      expect(bar.style.transform).toBe('');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

const available: StoryReplyView = {
  id: 'story-chidi-1',
  isAvailable: true,
  kind: 'photo',
  imageUrl: '/story.jpg',
  ownerId: 'chidi-okafor',
  expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
};
const gone: StoryReplyView = {
  id: 'story-chidi-1',
  isAvailable: false,
  kind: null,
  imageUrl: null,
  ownerId: null,
  expiresAt: null,
};

describe('Story replies in the chat', () => {
  it('shows "You replied to their story" with the picture, which opens that story', () => {
    wrap(
      <TextBodyWithPost post={undefined} story={available} text="Nice notes" isMine>
        <p>Nice notes</p>
      </TextBodyWithPost>,
    );
    expect(screen.getByText(chat.mine)).toBeTruthy();
    expect(screen.getByText('Nice notes')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: chat.openLabel }));
    expect(useStoryUi.getState().overlay).toEqual({
      kind: 'viewer',
      personIds: ['chidi-okafor'],
      index: 0,
      storyId: 'story-chidi-1',
    });
  });

  it('opens your own story from a reply to it', () => {
    wrap(
      <TextBodyWithPost post={undefined} story={available} text="Love it" isMine={false}>
        <p>Love it</p>
      </TextBodyWithPost>,
    );
    expect(screen.getByText(chat.theirs)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: chat.openYoursLabel }));
    expect(useStoryUi.getState().overlay).toMatchObject({ personIds: [ME_ID] });
  });

  it('says "Story unavailable" once it ran out or was removed, keeping the words', () => {
    wrap(
      <TextBodyWithPost post={undefined} story={gone} text="Nice notes" isMine>
        <p>Nice notes</p>
      </TextBodyWithPost>,
    );
    expect(screen.getByText(chat.unavailable)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Nice notes')).toBeTruthy();
  });

  it('shows an emoji-only reply large, without its bubble', () => {
    wrap(
      <TextBodyWithPost post={undefined} story={available} text="🔥" isMine>
        <p data-testid="bubble">🔥</p>
      </TextBodyWithPost>,
    );
    expect(screen.getByRole('img', { name: '🔥' })).toBeTruthy();
    expect(screen.queryByTestId('bubble')).toBeNull();
    expect(isEmojiOnly('❤️')).toBe(true);
    expect(isEmojiOnly('👏🏽')).toBe(true);
    expect(isEmojiOnly('Nice 🔥')).toBe(false);
  });

  it('carries the story from the API into the thread, and words the list preview', () => {
    const [item] = mapMessages(
      [
        {
          id: 'm1',
          fromMe: false,
          text: 'Good luck!',
          attachment: null,
          story: available,
          at: new Date().toISOString(),
          status: null,
          isRemoved: false,
          isDeleted: false,
          editedAt: null,
          replyTo: null,
          reactions: [],
        },
      ],
      [],
      'chidi',
    );
    expect(item).toMatchObject({ kind: 'text', story: available });
    const base = useMessagesStore.getState().conversations[0] as Conversation;
    const live = (summary: Conversation['summary']) => previewOf({ ...base, summary });
    expect(live({ text: 'Good luck!', fromMe: false, isStoryReply: true })).toEqual({
      kind: 'storyReply',
      byMe: false,
      text: 'Good luck!',
    });
    expect(live({ text: '🔥', fromMe: true, isStoryReply: true })).toMatchObject({
      kind: 'storyReply',
      byMe: true,
    });
    expect(messages.Messages.list.storyReply).toBe('Replied to your story: {text}');
    expect(messages.Messages.list.storyReplyMine).toBe('You replied to their story');
  });
});

describe('Mock Messages API', () => {
  it('replies to a sample story in the chat with that partner, and hides it once it ran out', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const api = createMockMessagesApi();
    const result = await api.replyToStory('story-chidi-1', 'Good luck!', {
      partnerId: 'chidi',
      preview: available,
    });
    expect(result.message).toMatchObject({ text: 'Good luck!', story: { isAvailable: true } });
    const list = await api.conversations();
    const chidi = list.items.find((entry) => entry.id === result.conversationId);
    expect(chidi?.lastMessage?.isStoryReply).toBe(true);

    await expect(
      api.replyToStory('story-chidi-1', 'Too late', { partnerId: 'chidi', preview: gone }),
    ).rejects.toMatchObject({ status: 400 });

    vi.setSystemTime(Date.now() + 2 * 3_600_000);
    const page = await api.messages(result.conversationId);
    expect(page.items.at(-1)?.story).toMatchObject({ isAvailable: false, imageUrl: null });
  });
});

describe('Sending fails', () => {
  it('keeps the words, says the reply didn’t send and holds the story', async () => {
    replyToStory.mockRejectedValue(new Error('offline'));
    await openChidi();
    fireEvent.change(field(), { target: { value: 'Hi' } });
    fireEvent.click(screen.getByRole('button', { name: viewer.replySend }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledTimes(1));
    expect(notifyError).toHaveBeenCalledWith(
      expect.objectContaining({ title: viewer.replyFailed }),
    );
    expect((field() as HTMLInputElement).value).toBe('Hi');
    expect(screen.queryByText(viewer.replySent)).toBeNull();
  });
});
