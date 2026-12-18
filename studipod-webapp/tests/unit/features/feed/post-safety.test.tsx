import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FeedOverlayHost } from '@/features/feed/components/feed-overlay-host';
import { likersOf } from '@/features/feed/components/post/liked-by';
import { closeOverlay, openOver } from '@/features/feed/components/post/overlay-return';
import { PostPage } from '@/features/feed/components/post/post-page';
import {
  copyText,
  resolvePost,
  targetPath,
  targetPersonId,
} from '@/features/feed/components/post/post-lookup';
import { sharePartners } from '@/features/feed/components/post/share-overlay';
import { HiddenPostNotice } from '@/features/feed/components/safety/hidden-post';
import { REPORT_REASONS, reportKey } from '@/features/feed/components/safety/report-overlay';
import { useFeedStore } from '@/features/feed/lib/feed-store';
import { useFeedUi, type FeedOverlay } from '@/features/feed/lib/feed-ui-store';
import { findPost, MY_POSTS } from '@/features/feed/lib/sample-feed';
import { messages } from '@/i18n/messages';

const notifySuccess = vi.fn();
const notifyError = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifySuccess(content),
    error: (content: unknown) => notifyError(content),
    info: vi.fn(),
    warning: vi.fn(),
    dismiss: vi.fn(),
  },
}));

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/feed',
  useSearchParams: () => new URLSearchParams(),
}));

const INITIAL_FEED = useFeedStore.getState();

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

type ToastArgs = { title: string; description?: string; action?: { onClick: () => void } };
const lastToast = (): ToastArgs => notifySuccess.mock.calls.at(-1)?.[0] as ToastArgs;

beforeEach(() => {
  useFeedStore.setState(INITIAL_FEED, true);
  useFeedUi.setState({ overlay: null });
  notifySuccess.mockClear();
  notifyError.mockClear();
  push.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('post lookups', () => {
  it('prefers your edited post and hides deleted ones', () => {
    const edited = { ...MY_POSTS[0]!, caption: 'Edited caption' };
    expect(resolvePost(edited.id, [edited], {})?.caption).toBe('Edited caption');
    expect(resolvePost(edited.id, [edited], { [edited.id]: true })).toBeUndefined();
    expect(resolvePost('post-chidi-ultrasound', [], {})?.authorId).toBe('chidi-okafor');
  });

  it('finds who wrote a comment, including replies', () => {
    const target = { type: 'comment', id: 'c1r1', parentId: 'post-chidi-ultrasound' } as const;
    expect(targetPersonId(target, [], {})).toBe('chidi-okafor');
    expect(targetPersonId({ type: 'reel', id: 'reel-sarah' }, [], {})).toBe('sarah-kelly');
  });

  it('builds the links Share copies', () => {
    expect(targetPath({ type: 'post', id: 'post-tom-oral' })).toBe('/feed/posts/post-tom-oral');
    expect(targetPath({ type: 'profile', id: 'me' })).toBe('/profile');
    expect(targetPath({ type: 'reel', id: 'reel-ben' })).toBe('/feed/reels?reel=reel-ben');
  });

  it('copies with the Clipboard API, falling back when it is refused', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.assign(navigator, { clipboard: { writeText } });
    await expect(copyText('hello')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('hello');

    Object.assign(navigator, { clipboard: { writeText: () => Promise.reject(new Error('no')) } });
    const execCommand = vi.fn(() => true);
    Object.assign(document, { execCommand });
    await expect(copyText('fallback')).resolves.toBe(true);
    expect(execCommand).toHaveBeenCalledWith('copy');
  });
});

describe('who liked a post', () => {
  it('lists the named person first, never the author, and you first when you liked it', () => {
    const post = findPost('post-chidi-ultrasound')!;
    const people = likersOf(post, 5, true, {});
    expect(people).toHaveLength(5);
    expect(people[0]!.id).toBe('me');
    expect(people[1]!.id).toBe('sarah-kelly');
    expect(people.some((person) => person.id === post.authorId)).toBe(false);
    expect(likersOf(post, 3, false, { 'sarah-kelly': true }).map((p) => p.id)).not.toContain(
      'sarah-kelly',
    );
  });

  it('shows Follow, which becomes Requested', () => {
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'likedBy', postId: 'post-chidi-ultrasound' });
    expect(screen.getByRole('heading', { name: 'Liked by 24 people' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Message Sarah Kelly' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Follow Ifeoma Nwosu' }));
    expect(useFeedStore.getState().requested['ifeoma-nwosu']).toBe(true);
    expect(
      screen.getByRole('button', { name: 'Cancel your partner request to Ifeoma Nwosu' }),
    ).toBeTruthy();
  });
});

describe('overlays opened from the viewer', () => {
  it('come back to the viewer, unless the action was final', () => {
    const viewer: FeedOverlay = { kind: 'viewer', postId: 'post-ben-heart', showComments: true };
    openOver({ kind: 'share', target: { type: 'post', id: 'post-ben-heart' } }, viewer);
    closeOverlay();
    expect(useFeedUi.getState().overlay).toEqual(viewer);

    openOver({ kind: 'block', personId: 'ben-turner' }, viewer);
    closeOverlay({ isFinal: true });
    expect(useFeedUi.getState().overlay).toBeNull();
  });
});

describe('Report', () => {
  it('offers the right reasons for each kind of report', () => {
    expect(REPORT_REASONS.comment).toHaveLength(5);
    expect(REPORT_REASONS.profile[0]).toBe('impersonation');
    expect(reportKey({ type: 'comment', id: 'c2', parentId: 'post-x' })).toBe('post-x#c2');
  });

  it('needs a reason, then records the report anonymously and can block too', () => {
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'report', target: { type: 'post', id: 'post-chidi-ultrasound' } });
    const dialog = screen.getByRole('dialog', { name: 'Report this post' });
    expect(within(dialog).getByText(/Chidi Okafor won’t know who reported it/)).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    expect(within(dialog).getByText('Choose a reason to send the report.')).toBeTruthy();

    fireEvent.click(within(dialog).getByLabelText('Questions from a live exam'));
    fireEvent.click(within(dialog).getByLabelText('Also block Chidi Okafor'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));

    const state = useFeedStore.getState();
    expect(state.reported['post-chidi-ultrasound']).toBe(true);
    expect(state.blocked['chidi-okafor']).toBe(true);
    expect(lastToast().title).toBe('Thanks for telling us');
    expect(lastToast().description).toContain('won’t know it was you');
  });

  it('reports a profile with the person named', () => {
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'report', target: { type: 'profile', id: 'marcus-green' } });
    const dialog = screen.getByRole('dialog', { name: 'Report Marcus Green' });
    fireEvent.click(within(dialog).getByLabelText('Pretending to be someone else'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    expect(useFeedStore.getState().reportedPeople['marcus-green']).toBe(true);
    expect(lastToast().title).toBe('Report sent. Thanks for keeping StudiPod safe.');
  });
});

describe('Share', () => {
  it('never offers blocked people or the profile being shared', () => {
    const ids = sharePartners({ type: 'profile', id: 'sarah-kelly' }, { 'ben-turner': true }).map(
      (p) => p.id,
    );
    expect(ids).not.toContain('sarah-kelly');
    expect(ids).not.toContain('ben-turner');
    expect(ids).toContain('chidi-okafor');
  });

  it('sends to the people and groups you tick and says who', () => {
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'share', target: { type: 'post', id: 'post-chidi-ultrasound' } });
    const dialog = screen.getByRole('dialog', { name: 'Share post' });
    expect(
      (within(dialog).getByRole('button', { name: /^Send/ }) as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Sarah Kelly/ }));
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Final FRCA · Sep 2027/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send to 2' }));
    expect(lastToast().title).toBe('Post sent');
    expect(lastToast().description).toBe(
      'Sent to Sarah Kelly and the Final FRCA · Sep 2027 group.',
    );
    expect(useFeedUi.getState().overlay).toBeNull();
  });

  it('filters by search and shows when nothing matches', () => {
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'share', target: { type: 'reel', id: 'reel-ben' } });
    const dialog = screen.getByRole('dialog', { name: 'Send reel' });
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: 'zzz' } });
    expect(within(dialog).getByText('No partners or groups match “zzz”.')).toBeTruthy();
  });
});

describe('post menu, block and delete', () => {
  it('offers Hide, Mute, Report and Block on someone else’s post', () => {
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'postMenu', postId: 'post-sarah-stations' });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Hide post' }));
    expect(useFeedStore.getState().hidden['post-sarah-stations']).toBe(true);
    expect(lastToast().title).toBe('Post hidden');
    act(() => lastToast().action?.onClick());
    expect(useFeedStore.getState().hidden['post-sarah-stations']).toBeUndefined();

    openOverlay({ kind: 'postMenu', postId: 'post-sarah-stations' });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Block Sarah Kelly' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Block Sarah Kelly?' });
    expect(within(dialog).getByText(/You’ll stop being study partners/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Block' }));
    expect(useFeedStore.getState().blocked['sarah-kelly']).toBe(true);
    expect(lastToast().title).toBe('Sarah Kelly blocked');
  });

  it('lets you turn comments off and delete your own post', () => {
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'postMenu', postId: 'post-me-notes' });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Turn off comments' }));
    expect(useFeedStore.getState().myPosts[0]!.areCommentsOff).toBe(true);

    openOverlay({ kind: 'postMenu', postId: 'post-me-notes' });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit post' }));
    expect(useFeedUi.getState().overlay).toEqual({
      kind: 'composer',
      mode: 'post',
      editPostId: 'post-me-notes',
    });

    openOverlay({ kind: 'deletePost', postId: 'post-me-notes' });
    fireEvent.click(screen.getByRole('button', { name: 'Delete post' }));
    expect(useFeedStore.getState().deleted['post-me-notes']).toBe(true);
    expect(lastToast().title).toBe('Post deleted');
  });
});

describe('Post hidden notice', () => {
  it('mutes the author, and Undo brings the post back after it folds away', () => {
    vi.useFakeTimers();
    const post = findPost('post-rahul-cards')!;
    useFeedStore.getState().hidePost(post.id);
    render(withIntl(<HiddenPostNotice post={post} />));
    fireEvent.click(screen.getByRole('button', { name: 'Mute Rahul Patel' }));
    expect(useFeedStore.getState().muted['rahul-patel']).toBe(true);
    expect(lastToast().title).toBe('Rahul Patel muted');

    fireEvent.click(screen.getByRole('button', { name: 'Undo hiding Rahul Patel’s post' }));
    expect(useFeedStore.getState().hidden[post.id]).toBe(true);
    act(() => vi.advanceTimersByTime(220));
    expect(useFeedStore.getState().hidden[post.id]).toBeUndefined();
  });
});

describe('Post viewer and comments', () => {
  it('opens with comments, posts a comment and a reply', () => {
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'viewer', postId: 'post-chidi-ultrasound', showComments: true });
    expect(screen.getByRole('heading', { name: /Comments\s*8/ })).toBeTruthy();
    expect(screen.getByText('This is brilliant. Saving it for Sunday’s mock.')).toBeTruthy();

    const field = screen.getByPlaceholderText('Add a comment for Chidi Okafor');
    fireEvent.change(field, { target: { value: 'Thank you for this' } });
    fireEvent.submit(field.closest('form')!);
    expect(screen.getByText('Thank you for this')).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Comments\s*9/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Reply to Rahul Patel' }));
    expect(screen.getByText('Replying to Rahul Patel')).toBeTruthy();
    const reply = screen.getByPlaceholderText('Reply to Rahul Patel');
    fireEvent.change(reply, { target: { value: 'Aliasing is on page two' } });
    fireEvent.submit(reply.closest('form')!);
    expect(screen.getByText('Aliasing is on page two')).toBeTruthy();
  });

  it('likes a comment and shows replies on request', () => {
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'viewer', postId: 'post-chidi-ultrasound', showComments: true });
    fireEvent.click(screen.getByRole('button', { name: 'Like Rahul Patel’s comment' }));
    expect(screen.getByRole('button', { name: 'Unlike Rahul Patel’s comment' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'View 1 reply' }));
    expect(screen.getByText('Thank you, Sarah. Tell me how the mock goes.')).toBeTruthy();
  });

  it('says when comments are turned off or there are none yet', () => {
    const mine = useFeedStore.getState().myPosts[0]!;
    useFeedStore.getState().updatePost({ ...mine, areCommentsOff: true });
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'viewer', postId: mine.id, showComments: true });
    expect(screen.getByText('Comments are turned off')).toBeTruthy();
    expect(screen.queryByPlaceholderText(/Add a comment/)).toBeNull();
  });

  it('shows that a post is not available for unknown ids or blocked authors', () => {
    useFeedStore.getState().block('tom-walker');
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'viewer', postId: 'post-tom-oral' });
    expect(screen.getByRole('heading', { name: 'This post isn’t available' })).toBeTruthy();
  });

  it('sends from the viewer and comes back to it', () => {
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'viewer', postId: 'post-ben-heart' });
    fireEvent.click(screen.getByRole('button', { name: 'Send, 5 shares' }));
    expect(useFeedUi.getState().overlay?.kind).toBe('share');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(useFeedUi.getState().overlay).toEqual({
      kind: 'viewer',
      postId: 'post-ben-heart',
      showComments: false,
    });
  });
});

describe('post page', () => {
  it('shows the post with its comments', () => {
    render(withIntl(<PostPage postId="post-marcus-aws" />));
    expect(screen.getAllByText('Marcus Green').length).toBeGreaterThan(0);
    expect(screen.getByText('Congratulations, Marcus. Well deserved.')).toBeTruthy();
  });

  it('shows the not-available state for an unknown post', () => {
    render(withIntl(<PostPage postId="nope" />));
    expect(screen.getByRole('heading', { name: 'This post isn’t available' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Back to Feed' }).getAttribute('href')).toBe('/feed');
  });
});

describe('reel reports', () => {
  it('reports a reel without naming the poster and without a block option', () => {
    render(withIntl(<FeedOverlayHost />));
    openOverlay({ kind: 'report', target: { type: 'reel', id: 'reel-priya' } });
    const dialog = screen.getByRole('dialog', { name: 'Report this reel' });
    expect(
      within(dialog).getByText(/The person who posted it won’t know who reported it/),
    ).toBeTruthy();
    expect(within(dialog).queryByLabelText(/Also block/)).toBeNull();

    fireEvent.click(within(dialog).getByLabelText('Spam or advertising'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));

    expect(useFeedStore.getState().blocked['priya-shah']).toBeFalsy();
    expect(lastToast().description).toBe(
      'We’ll review the reel. The person who posted it won’t know it was you.',
    );
  });
});
