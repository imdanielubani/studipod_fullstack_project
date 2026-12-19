import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PartnerReelsViewer } from '@/features/feed/components/reels/partner-reels-viewer';
import {
  clampIndex,
  durationMs,
  firstUnseenIndex,
  isReelVisible,
  nextPosition,
  parseAgo,
  parseReelsPreview,
  parseReelsTab,
  partnerReelGroups,
  previousPosition,
  reelCommentTotal,
  reelsForTab,
  replyKey,
  tabForLink,
  visibleGroups,
} from '@/features/feed/components/reels/reel-data';
import { ReelsPage } from '@/features/feed/components/reels/reels-page';
import { useFeedStore } from '@/features/feed/lib/feed-store';
import { useFeedUi } from '@/features/feed/lib/feed-ui-store';
import { DISCOVER_REELS, ME_ID } from '@/features/feed/lib/sample-feed';
import { messages } from '@/i18n/messages';

const notifySuccess = vi.fn();
const notifyError = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifySuccess(content),
    error: (content: unknown) => notifyError(content),
    info: vi.fn(),
    dismiss: vi.fn(),
  },
}));

const push = vi.fn();
const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push, replace, back: vi.fn() }),
  usePathname: () => '/feed/reels',
}));

const NO_FLAGS = { notInterested: {}, reported: {}, muted: {}, blocked: {} };
const INITIAL_FEED = useFeedStore.getState();

function renderWithIntl(node: React.ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {node}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  useFeedStore.setState(INITIAL_FEED, true);
  useFeedUi.setState({ overlay: null });
  notifySuccess.mockClear();
  notifyError.mockClear();
  push.mockClear();
  replace.mockClear();
});

describe('reel data', () => {
  it('reads the preview and tab from the address, defaulting safely', () => {
    expect(parseReelsPreview('noComments')).toBe('noComments');
    expect(parseReelsPreview('nonsense')).toBe('default');
    expect(parseReelsTab('partners')).toBe('partners');
    expect(parseReelsTab(['partners'])).toBe('forYou');
  });

  it('turns reel lengths and comment times into numbers and parts', () => {
    expect(durationMs('0:58')).toBe(58_000);
    expect(durationMs('1:04')).toBe(64_000);
    expect(durationMs('soon')).toBe(30_000);
    expect(parseAgo('2h')).toEqual({ unit: 'hours', count: 2 });
    expect(parseAgo('45m')).toEqual({ unit: 'minutes', count: 45 });
    expect(parseAgo('now')).toEqual({ unit: 'now' });
    expect(parseAgo('25 November')).toEqual({ unit: 'text', text: '25 November' });
    expect(clampIndex(9, 3)).toBe(2);
    expect(clampIndex(-1, 3)).toBe(0);
  });

  it('puts your reel first, then each partner with all their reels', () => {
    const groups = partnerReelGroups();
    expect(groups[0]?.person.id).toBe(ME_ID);
    expect(groups[1]?.person.name).toBe('Chidi Okafor');
    expect(groups[1]?.reels).toHaveLength(3);
    expect(reelsForTab('partners').some((reel) => reel.authorId === ME_ID)).toBe(false);
    expect(reelsForTab('forYou')).toBe(DISCOVER_REELS);
  });

  it('steps through a partner’s reels, then on to the next partner, then ends', () => {
    const groups = partnerReelGroups();
    const last = groups.length - 1;
    const lastReel = (groups[last]?.reels.length ?? 1) - 1;
    expect(nextPosition(groups, { group: 1, reel: 0 }, {})).toEqual({ group: 1, reel: 1 });
    expect(nextPosition(groups, { group: 1, reel: 2 }, {})).toEqual({ group: 2, reel: 0 });
    expect(nextPosition(groups, { group: last, reel: lastReel }, {})).toBeNull();
    expect(previousPosition(groups, { group: 2, reel: 0 })).toEqual({ group: 1, reel: 2 });
    expect(previousPosition(groups, { group: 0, reel: 0 })).toBeNull();
  });

  it('starts a partner at their first reel you have not watched', () => {
    const reels = partnerReelGroups()[1]?.reels ?? [];
    expect(firstUnseenIndex(reels, {})).toBe(0);
    expect(firstUnseenIndex(reels, { 'reel-chidi': true })).toBe(1);
    const allSeen = Object.fromEntries(reels.map((reel) => [reel.id, true] as const));
    expect(firstUnseenIndex(reels, allSeen)).toBe(0);
  });

  it('hides reels you are not interested in and people you muted or blocked', () => {
    const reel = DISCOVER_REELS[0]!;
    expect(isReelVisible(reel, NO_FLAGS)).toBe(true);
    expect(isReelVisible(reel, { ...NO_FLAGS, notInterested: { [reel.id]: true } })).toBe(false);
    expect(isReelVisible(reel, { ...NO_FLAGS, blocked: { [reel.authorId]: true } })).toBe(false);
    const groups = visibleGroups(partnerReelGroups(), {
      ...NO_FLAGS,
      muted: { 'chidi-okafor': true },
    });
    expect(groups.some((group) => group.person.id === 'chidi-okafor')).toBe(false);
  });

  it('counts comments and builds links and keys', () => {
    const reel = DISCOVER_REELS[0]!;
    expect(reelCommentTotal(reel, 4, 0)).toBe(14);
    expect(reelCommentTotal(reel, 0, 0)).toBe(0);
    expect(reelCommentTotal(reel, 0, 2)).toBe(2);
    expect(tabForLink(undefined, 'reel-sarah-physics')).toBe('partners');
    expect(tabForLink(undefined, 'reel-marcus')).toBe('forYou');
    expect(tabForLink('forYou', 'reel-sarah-physics')).toBe('forYou');
    expect(replyKey('reel-priya', 'c1')).toBe('reel-priya/replies/c1');
  });
});

describe('Reels page', () => {
  it('shows the first reel with its author, Follow and actions', () => {
    renderWithIntl(<ReelsPage tab="forYou" preview="default" />);
    const dialog = screen.getByRole('dialog', { name: 'Reels' });
    expect(within(dialog).getByRole('tab', { name: 'Reels', selected: true })).toBeTruthy();
    expect(within(dialog).getAllByRole('link', { name: 'Priya Shah' }).length).toBeGreaterThan(0);
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Follow Priya Shah' })[0]!);
    expect(useFeedStore.getState().requested['priya-shah']).toBe(true);
  });

  it('likes, saves and opens Send and Report from a reel', () => {
    renderWithIntl(<ReelsPage tab="forYou" preview="default" />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Like, 128 likes' })[0]!);
    expect(useFeedStore.getState().likes['reel-priya']).toBe(true);
    fireEvent.click(screen.getAllByRole('button', { name: 'Save reel' })[0]!);
    expect(useFeedStore.getState().saved['reel-priya']).toBe(true);
    fireEvent.click(screen.getAllByRole('button', { name: 'Send, 6 shares' })[0]!);
    expect(useFeedUi.getState().overlay).toEqual({
      kind: 'share',
      target: { type: 'reel', id: 'reel-priya' },
    });
  });

  it('pauses and plays when the reel is tapped', () => {
    renderWithIntl(<ReelsPage tab="forYou" preview="default" />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Pause reel' })[0]!);
    expect(screen.getAllByRole('button', { name: 'Play reel' }).length).toBeGreaterThan(0);
  });

  it('opens comments, adds one, replies and deletes yours with a toast', () => {
    renderWithIntl(<ReelsPage tab="forYou" preview="default" />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Comments, 14 comments' })[0]!);
    const panel = screen.getByRole('region', { name: 'Comments' });
    expect(
      within(panel).getByText('Could you do one on the oxygen dissociation curve next?'),
    ).toBeTruthy();

    const field = within(panel).getByLabelText('Add a comment for Priya Shah');
    fireEvent.change(field, { target: { value: 'This is really helpful, thank you.' } });
    fireEvent.submit(field.closest('form')!);
    expect(within(panel).getByText('This is really helpful, thank you.')).toBeTruthy();
    expect(within(panel).getByText('15')).toBeTruthy();

    fireEvent.click(within(panel).getAllByRole('button', { name: 'Reply' })[1]!);
    expect(within(panel).getByText('Replying to')).toBeTruthy();
    const replyField = within(panel).getByLabelText('Reply to Sarah Kelly');
    fireEvent.change(replyField, { target: { value: 'Agreed, this helped me too.' } });
    fireEvent.submit(replyField.closest('form')!);
    expect(within(panel).getByText('Agreed, this helped me too.')).toBeTruthy();

    fireEvent.click(
      within(panel).getAllByRole('button', { name: 'More options for Daniel Ubani’s comment' })[0]!,
    );
    fireEvent.click(within(panel).getByRole('menuitem', { name: 'Delete comment' }));
    expect(notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Comment deleted' }),
    );
    expect(within(panel).queryByText('This is really helpful, thank you.')).toBeNull();
  });

  it('shrinks the reel above the comments sheet, with quick emoji in the sheet', () => {
    vi.useFakeTimers();
    // Phones and tablets: the sheet, with the reel itself shrunk above it.
    globalThis.__mediaMatches = false;
    renderWithIntl(<ReelsPage tab="forYou" preview="default" />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Comments, 14 comments' })[0]!);
    const panel = screen.getByRole('region', { name: 'Comments' });
    const field = within(panel).getByLabelText('Add a comment for Priya Shah') as HTMLInputElement;
    fireEvent.click(within(panel).getByRole('button', { name: 'Add fire' }));
    expect(field.value).toBe('🔥');
    // The bar under the reel gives way to the sheet's own field.
    expect(screen.getAllByLabelText('Add a comment for Priya Shah')).toHaveLength(1);

    // Tapping the small reel closes the comments.
    fireEvent.click(screen.getByRole('button', { name: 'Back to the reel' }));
    act(() => vi.advanceTimersByTime(200));
    expect(screen.queryByRole('region', { name: 'Comments' })).toBeNull();
    vi.useRealTimers();
  });

  it('closes Reels when the dark background is clicked, not the reel', () => {
    renderWithIntl(<ReelsPage tab="forYou" preview="default" />);
    const slide = screen.getAllByRole('region', { name: /Reel 1 of/ })[0]!;
    fireEvent.click(slide.querySelector('[data-viewer-content]')!);
    expect(push).not.toHaveBeenCalled();
    fireEvent.click(slide);
    expect(push).toHaveBeenCalledWith('/feed');
  });

  it('reports a comment and copies its text', async () => {
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
    renderWithIntl(<ReelsPage tab="forYou" preview="default" />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Comments, 14 comments' })[0]!);
    const panel = screen.getByRole('region', { name: 'Comments' });
    fireEvent.click(
      within(panel).getByRole('button', { name: 'More options for Sarah Kelly’s comment' }),
    );
    await act(async () => {
      fireEvent.click(within(panel).getByRole('menuitem', { name: 'Copy text' }));
    });
    expect(notifySuccess).toHaveBeenCalledWith(expect.objectContaining({ title: 'Text copied' }));
    fireEvent.click(
      within(panel).getByRole('button', { name: 'More options for Rahul Patel’s comment' }),
    );
    fireEvent.click(within(panel).getByRole('menuitem', { name: 'Report comment' }));
    expect(useFeedUi.getState().overlay).toEqual({
      kind: 'report',
      target: { type: 'comment', id: 'c2', parentId: 'reel-priya' },
    });
  });

  it('shows "No comments yet" in that preview', () => {
    renderWithIntl(<ReelsPage tab="forYou" preview="noComments" />);
    const panel = screen.getByRole('region', { name: 'Comments' });
    expect(within(panel).getByText('No comments yet')).toBeTruthy();
    expect(within(panel).getByText('0')).toBeTruthy();
  });

  it('marks a reel not interested from its options, with a toast', () => {
    renderWithIntl(<ReelsPage tab="forYou" preview="default" />);
    fireEvent.click(
      screen.getAllByRole('button', { name: 'More options for Priya Shah’s reel' })[0]!,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Not interested' }));
    expect(useFeedStore.getState().notInterested['reel-priya']).toBe(true);
    expect(notifySuccess).toHaveBeenCalledWith(expect.objectContaining({ title: 'Got it' }));
  });

  it('opens Report reel from the options', () => {
    renderWithIntl(<ReelsPage tab="forYou" preview="default" />);
    fireEvent.click(
      screen.getAllByRole('button', { name: 'More options for Priya Shah’s reel' })[0]!,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Report reel' }));
    expect(useFeedUi.getState().overlay).toEqual({
      kind: 'report',
      target: { type: 'reel', id: 'reel-priya' },
    });
  });

  it('shows the empty, partners empty, loading and error states', () => {
    const { unmount } = renderWithIntl(<ReelsPage tab="forYou" preview="empty" />);
    expect(screen.getByText('No reels yet')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Create reel' }));
    expect(useFeedUi.getState().overlay).toEqual({ kind: 'composer', mode: 'reel' });
    unmount();

    const partners = renderWithIntl(<ReelsPage tab="partners" preview="partnersEmpty" />);
    expect(screen.getByText('No partner reels yet')).toBeTruthy();
    partners.unmount();

    const loading = renderWithIntl(<ReelsPage tab="forYou" preview="loading" />);
    expect(screen.getByRole('status')).toBeTruthy();
    loading.unmount();

    renderWithIntl(<ReelsPage tab="forYou" preview="error" />);
    expect(screen.getByRole('alert').textContent).toContain('We couldn’t load reels');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Loading reels')).toBeTruthy();
  });

  it('starts at the reel a copied link names', () => {
    renderWithIntl(<ReelsPage tab="forYou" preview="default" startReelId="reel-marcus" />);
    expect(
      screen
        .getByRole('region', { name: 'Reel 2 of 2, Reel by Marcus Green' })
        .hasAttribute('inert'),
    ).toBe(false);
  });

  it('switches tabs and closes back to the Feed', () => {
    renderWithIntl(<ReelsPage tab="partners" preview="default" />);
    expect(screen.getAllByText('Study partner · 2 hours ago').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('tab', { name: 'Reels' }));
    expect(replace).toHaveBeenCalledWith('/feed/reels', { scroll: false });
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Reels' }), { key: 'Escape' });
    expect(push).toHaveBeenCalledWith('/feed');
  });
});

describe('Partner reels', () => {
  it('starts at the partner, marks the reel seen and moves on', () => {
    renderWithIntl(<PartnerReelsViewer personId="sarah-kelly" />);
    expect(screen.getByRole('article', { name: 'Reel 1 of 2 from Sarah Kelly' })).toBeTruthy();
    expect(useFeedStore.getState().seenReels['reel-sarah']).toBe(true);
    fireEvent.click(screen.getAllByRole('button', { name: 'Next reel' })[0]!);
    expect(screen.getByRole('article', { name: 'Reel 2 of 2 from Sarah Kelly' })).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Partner reels' }), { key: 'ArrowRight' });
    expect(screen.getByRole('article', { name: /from Rahul Patel/ })).toBeTruthy();
  });

  it('sends a reply with a toast', () => {
    renderWithIntl(<PartnerReelsViewer personId="chidi-okafor" />);
    const field = screen.getByLabelText('Reply to Chidi Okafor');
    fireEvent.change(field, { target: { value: 'See you at 7' } });
    fireEvent.submit(field.closest('form')!);
    expect(notifySuccess).toHaveBeenCalledWith(expect.objectContaining({ title: 'Reply sent' }));
  });

  it('goes back to the Feed after the last partner', () => {
    const groups = partnerReelGroups();
    const last = groups[groups.length - 1]!;
    useFeedStore.setState({
      seenReels: Object.fromEntries(
        last.reels.slice(0, -1).map((reel) => [reel.id, true] as const),
      ),
    });
    renderWithIntl(<PartnerReelsViewer personId={last.person.id} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Next reel' })[0]!);
    expect(push).toHaveBeenCalledWith('/feed');
  });

  it('says so when the person has no reels', () => {
    renderWithIntl(<PartnerReelsViewer personId="nobody" />);
    expect(screen.getByText('These reels aren’t available')).toBeTruthy();
  });
});
