import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ExpandableCaption, shortenAtWord } from '@/features/feed/components/expandable-caption';
import { FeedOverlayHost } from '@/features/feed/components/feed-overlay-host';
import { PostCard } from '@/features/feed/components/post/post-card';
import { insertAtCursor } from '@/features/feed/components/quick-emoji-row';
import { reelForPost } from '@/features/feed/components/reels/reel-data';
import { useFeedStore } from '@/features/feed/lib/feed-store';
import { useFeedUi, type FeedOverlay } from '@/features/feed/lib/feed-ui-store';
import { findPost } from '@/features/feed/lib/sample-feed';
import { messages } from '@/i18n/messages';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/feed',
  useSearchParams: () => new URLSearchParams(),
}));

const INITIAL_FEED = useFeedStore.getState();
const SEQUENCE = ['post-chidi-ultrasound', 'post-ben-heart', 'post-tom-oral'];

// The app always has a query client (AppProviders); on the sample it never fetches.
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

function withIntl(children: ReactNode) {
  return (
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
}

function openOverlay(overlay: FeedOverlay) {
  act(() => useFeedUi.getState().open(overlay));
}

beforeEach(() => {
  useFeedStore.setState(INITIAL_FEED, true);
  useFeedUi.setState({ overlay: null });
  push.mockClear();
});

afterEach(() => {
  globalThis.__mediaMatches = undefined;
});

describe('post viewer on desktop', () => {
  it('moves through the posts it was opened from with the buttons and arrow keys', () => {
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'viewer', postId: 'post-ben-heart', sequence: SEQUENCE });
    expect(screen.getByRole('region', { name: 'Post 2 of 3' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Next post' }));
    expect(screen.getByRole('region', { name: 'Post 3 of 3' })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Next post' }) as HTMLButtonElement).disabled).toBe(
      true,
    );

    const post = screen.getByRole('region', { name: 'Post 3 of 3' });
    fireEvent.keyDown(post, { key: 'ArrowUp' });
    fireEvent.keyDown(screen.getByRole('region', { name: 'Post 2 of 3' }), { key: 'ArrowUp' });
    expect(screen.getByRole('region', { name: 'Post 1 of 3' })).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Previous post' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('comes back to the post that was showing after Send', () => {
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'viewer', postId: 'post-chidi-ultrasound', sequence: SEQUENCE });
    fireEvent.click(screen.getByRole('button', { name: 'Next post' }));
    fireEvent.click(screen.getByRole('button', { name: /^Send, / }));
    expect(useFeedUi.getState().overlay?.kind).toBe('share');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(useFeedUi.getState().overlay).toMatchObject({
      kind: 'viewer',
      postId: 'post-ben-heart',
      sequence: SEQUENCE,
    });
  });

  it('still moves with the arrow keys when the viewer itself has focus', () => {
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'viewer', postId: 'post-chidi-ultrasound', sequence: SEQUENCE });
    const dialog = document.querySelector('dialog')!;
    fireEvent.keyDown(dialog, { key: 'ArrowDown' });
    expect(screen.getByRole('region', { name: 'Post 2 of 3' })).toBeTruthy();
    fireEvent.keyDown(dialog, { key: 'PageUp' });
    expect(screen.getByRole('region', { name: 'Post 1 of 3' })).toBeTruthy();
  });

  it('keeps the post on screen behind Send', () => {
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'viewer', postId: 'post-ben-heart', sequence: SEQUENCE });
    fireEvent.click(screen.getByRole('button', { name: /^Send, / }));
    expect(useFeedUi.getState().overlay?.kind).toBe('share');
    expect(screen.getByRole('region', { name: 'Post 2 of 3', hidden: true })).toBeTruthy();
    const viewer = document.querySelector('dialog[aria-label^="Post by"]') as HTMLDialogElement;
    expect(viewer.open).toBe(true);
  });

  it('has no arrows for a single post', () => {
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'viewer', postId: 'post-ben-heart' });
    expect(screen.queryByRole('button', { name: 'Next post' })).toBeNull();
  });

  it('closes when the dark background is clicked, not the post', () => {
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'viewer', postId: 'post-ben-heart', sequence: SEQUENCE });
    fireEvent.click(screen.getByRole('region', { name: 'Post 2 of 3' }));
    expect(useFeedUi.getState().overlay?.kind).toBe('viewer');

    const dialog = document.querySelector('dialog')!;
    fireEvent.click(dialog.firstElementChild!);
    expect(useFeedUi.getState().overlay).toBeNull();
  });

  it('uses the person’s posts when opened from their profile without a list', () => {
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'viewer', postId: 'post-ben-heart', fromProfile: true });
    // Ben's grid has more than one post, so the viewer can move on.
    expect(screen.getByRole('button', { name: 'Next post' })).toBeTruthy();
  });
});

describe('post viewer on phones', () => {
  it('closes when the dark around the photo is tapped, not the photo', () => {
    globalThis.__mediaMatches = false;
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'viewer', postId: 'post-ben-heart' });
    const photo = document.querySelector('dialog [data-viewer-content] img')!;
    fireEvent.click(photo);
    expect(useFeedUi.getState().overlay?.kind).toBe('viewer');
    const slide = document.querySelector('dialog section')!;
    fireEvent.click(slide.firstElementChild!);
    expect(useFeedUi.getState().overlay).toBeNull();
  });

  beforeEach(() => {
    globalThis.__mediaMatches = false;
  });

  it('swipes to the next post', () => {
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'viewer', postId: 'post-chidi-ultrasound', sequence: SEQUENCE });
    const first = screen.getByRole('region', { name: 'Post 1 of 3' });
    const scroller = first.parentElement!;
    // jsdom has no layout: each post counts as one pixel tall.
    scroller.scrollTop = 1;
    fireEvent.scroll(scroller);
    const second = screen.getByRole('region', { name: 'Post 2 of 3', hidden: true });
    expect(second.getAttribute('aria-hidden')).toBeNull();
    expect(first.getAttribute('aria-hidden')).toBe('true');
  });

  it('opens comments as a sheet under the shrunk photo, with quick emoji', () => {
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'viewer', postId: 'post-chidi-ultrasound', showComments: true });
    const reactions = screen.getByRole('group', { name: 'Quick reactions' });
    expect(within(reactions).getAllByRole('button')).toHaveLength(8);

    const field = screen.getByPlaceholderText('Add a comment for Chidi Okafor') as HTMLInputElement;
    fireEvent.change(field, { target: { value: 'Great' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add a red heart' }));
    expect(field.value).toBe('Great❤️');

    // Dragging the sheet down by its top closes it.
    const header = screen.getByRole('heading', { name: /^Comments/ }).parentElement!;
    fireEvent.pointerDown(header, { pointerId: 2, button: 0, clientY: 100 });
    fireEvent.pointerMove(header, { pointerId: 2, clientY: 260 });
    fireEvent.pointerUp(header, { pointerId: 2, clientY: 260 });
    expect(screen.queryByRole('group', { name: 'Quick reactions' })).toBeNull();

    // Open again: a tap on the dark above the sheet closes it too.
    fireEvent.click(screen.getAllByRole('button', { name: /^Comments, / })[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Back to the post' }).parentElement!);
    expect(screen.queryByRole('group', { name: 'Quick reactions' })).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: /^Comments, / })[0]!);

    // The shrunk photo closes the comments and the posts come back.
    fireEvent.click(screen.getByRole('button', { name: 'Back to the post' }));
    expect(screen.queryByRole('group', { name: 'Quick reactions' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Close post' })).toBeTruthy();
    expect(document.activeElement?.tagName).toBe('SECTION');
  });

  it('keeps the list on the post that is showing, also after comments', () => {
    const height = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(500);
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'viewer', postId: 'post-ben-heart', sequence: SEQUENCE });
    const scrollerOf = () => screen.getByRole('region', { name: 'Post 2 of 3' }).parentElement!;
    expect(scrollerOf().scrollTop).toBe(500);
    fireEvent.click(screen.getAllByRole('button', { name: /^Comments, / })[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Back to the post' }));
    expect(scrollerOf().scrollTop).toBe(500);
    height.mockRestore();
  });
});

describe('reels in the Feed', () => {
  it('finds the reel a Feed post shows', () => {
    expect(reelForPost(findPost('post-priya-cascade')!)?.id).toBe('reel-priya');
    expect(reelForPost(findPost('post-ben-heart')!)).toBeUndefined();
  });

  it('opens Reels at that reel when tapped', () => {
    render(withIntl(<PostCard post={findPost('post-priya-cascade')!} />));
    fireEvent.click(screen.getByRole('button', { name: 'Open the post' }));
    expect(push).toHaveBeenCalledWith('/feed/reels?reel=reel-priya');
    expect(useFeedUi.getState().overlay).toBeNull();
  });

  it('opens a photo post in the viewer with the Feed’s posts', () => {
    render(withIntl(<PostCard post={findPost('post-ben-heart')!} sequence={SEQUENCE} />));
    fireEvent.click(screen.getByRole('button', { name: 'Open the post' }));
    expect(useFeedUi.getState().overlay).toMatchObject({
      kind: 'viewer',
      postId: 'post-ben-heart',
      sequence: SEQUENCE,
    });
  });
});

describe('comments from a Feed card', () => {
  it('open over the Feed, not the post, and close by dragging down or tapping outside', () => {
    globalThis.__mediaMatches = false;
    render(
      withIntl(
        <>
          <PostCard post={findPost('post-ben-heart')!} />
          <FeedOverlayHost />
        </>,
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: /^Comment, / }));
    expect(useFeedUi.getState().overlay).toEqual({ kind: 'comments', postId: 'post-ben-heart' });
    expect(screen.getByRole('group', { name: 'Quick reactions' })).toBeTruthy();
    expect(document.querySelector('dialog[aria-label^="Post by"]')?.hasAttribute('open')).toBe(
      false,
    );

    const header = screen.getByRole('heading', { name: /^Comments/ }).parentElement!;
    fireEvent.pointerDown(header, { pointerId: 1, button: 0, clientY: 100 });
    fireEvent.pointerMove(header, { pointerId: 1, clientY: 260 });
    fireEvent.pointerUp(header, { pointerId: 1, clientY: 260 });
    expect(useFeedUi.getState().overlay).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /^Comment, / }));
    const sheet = screen.getByRole('group', { name: 'Quick reactions' }).closest('dialog')!;
    fireEvent.click(sheet);
    expect(useFeedUi.getState().overlay).toBeNull();
  });
});

describe('sharing your own profile', () => {
  it('reads Share your profile', () => {
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'share', target: { type: 'profile', id: 'me' } });
    expect(screen.getByRole('heading', { name: 'Share your profile' })).toBeTruthy();
  });
});

describe('See more', () => {
  it('shows See more only for long descriptions, and opens and folds them', () => {
    const heights = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(120);
    const visible = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(60);
    render(withIntl(<ExpandableCaption text="A long description that runs on" />));
    const more = screen.getByRole('button', { name: 'See more' });
    expect(more.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(more);
    expect(screen.getByRole('button', { name: 'See less' }).getAttribute('aria-expanded')).toBe(
      'true',
    );
    heights.mockRestore();
    visible.mockRestore();
  });

  it('shows See more for a long description on any screen, cut at a word', () => {
    const text =
      'Passed the AWS Solutions Architect exam this morning. Practising out loud with a partner every week made the difference.';
    render(withIntl(<ExpandableCaption text={text} />));
    expect(
      screen.getByText(
        /^Passed the AWS Solutions Architect exam this morning\. Practising out loud with a partner…$/,
      ),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'See more' }));
    expect(screen.getByText(text)).toBeTruthy();
  });

  it('cuts at the last whole word', () => {
    expect(shortenAtWord('one two three four', 12)).toBe('one two…');
    expect(shortenAtWord('short', 12)).toBeNull();
  });

  it('has no See more when the description fits', () => {
    render(withIntl(<ExpandableCaption text="Short" />));
    expect(screen.queryByRole('button', { name: 'See more' })).toBeNull();
  });
});

describe('quick emoji', () => {
  it('puts the emoji where the cursor is', () => {
    const field = document.createElement('input');
    field.value = 'Hello there';
    field.setSelectionRange(5, 5);
    expect(insertAtCursor('Hello there', '🔥', field)).toEqual({
      text: 'Hello🔥 there',
      cursor: 7,
    });
    expect(insertAtCursor('Hi', '👏', null)).toEqual({ text: 'Hi👏', cursor: 4 });
  });
});
