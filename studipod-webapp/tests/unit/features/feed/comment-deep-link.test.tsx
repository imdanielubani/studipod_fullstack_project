import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COMMENT_HIGHLIGHT_MS } from '@/features/feed/components/comment-focus';
import { PostPage } from '@/features/feed/components/post/post-page';
import { ReelsPage } from '@/features/feed/components/reels/reels-page';
import { useFeedStore } from '@/features/feed/lib/feed-store';
import { useFeedUi } from '@/features/feed/lib/feed-ui-store';
import { messages } from '@/i18n/messages';

vi.mock('@/components/ui/toast', () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/feed',
  useSearchParams: () => new URLSearchParams(),
}));

const INITIAL_FEED = useFeedStore.getState();
const scrolled: Element[] = [];

function renderWithIntl(node: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {node}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

/** The highlighted element around a comment's words, or null. */
const highlightOf = (text: string) => screen.getByText(text).closest('.bg-info-subtle');

beforeEach(() => {
  useFeedStore.setState(INITIAL_FEED, true);
  useFeedUi.setState({ overlay: null });
  scrolled.length = 0;
  Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
    scrolled.push(this);
  };
});

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
});

describe('a notification about a comment on a post', () => {
  it('scrolls to the comment and highlights it briefly', async () => {
    vi.useFakeTimers();
    renderWithIntl(<PostPage postId="post-marcus-aws" focusCommentId="c3" />);
    const words = 'Huge. How long did you prepare for?';
    expect(scrolled).toHaveLength(1);
    expect(scrolled[0]?.textContent).toContain(words);
    await act(async () => {
      vi.advanceTimersByTime(20);
    });
    expect(highlightOf(words)).toBeTruthy();
    expect(highlightOf('Congratulations, Marcus. Well deserved.')).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(COMMENT_HIGHLIGHT_MS);
    });
    expect(highlightOf(words)).toBeNull();
  });

  it('opens the thread of a reply and lets you fold it away again', async () => {
    renderWithIntl(<PostPage postId="post-chidi-ultrasound" focusCommentId="c1r1" />);
    const reply = 'Thank you, Sarah. Tell me how the mock goes.';
    expect(screen.getByText(reply)).toBeTruthy();
    expect(scrolled[0]?.textContent).toContain(reply);
    await waitFor(() => expect(highlightOf(reply)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Hide replies/ }));
    expect(screen.queryByText(reply)).toBeNull();
  });

  it('just opens the post when the comment is gone', () => {
    renderWithIntl(<PostPage postId="post-marcus-aws" focusCommentId="deleted" />);
    expect(screen.getByText('Congratulations, Marcus. Well deserved.')).toBeTruthy();
    expect(scrolled).toHaveLength(0);
    expect(document.querySelector('.bg-info-subtle')).toBeNull();
  });
});

describe('a notification about a comment on a reel', () => {
  it('opens that reel’s comments at the comment', async () => {
    renderWithIntl(
      <ReelsPage tab="forYou" preview="default" startReelId="reel-marcus" focusCommentId="c3" />,
    );
    const words = 'Brilliant result. Thank you for sharing what worked.';
    expect(await screen.findByText(words)).toBeTruthy();
    expect(scrolled.some((node) => node.textContent?.includes(words))).toBe(true);
    await waitFor(() => expect(highlightOf(words)).toBeTruthy());
  });

  it('opens the reel’s comments without error when the comment is gone', async () => {
    renderWithIntl(
      <ReelsPage
        tab="forYou"
        preview="default"
        startReelId="reel-marcus"
        focusCommentId="deleted"
      />,
    );
    expect(
      await screen.findByText('Congratulations, Marcus! Which practice tests did you use?'),
    ).toBeTruthy();
    expect(scrolled).toHaveLength(0);
  });

  it('keeps comments closed without a comment in the link', () => {
    renderWithIntl(<ReelsPage tab="forYou" preview="default" startReelId="reel-marcus" />);
    expect(screen.queryByText('Brilliant result. Thank you for sharing what worked.')).toBeNull();
  });
});
