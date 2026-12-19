import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as CollectionsModule from '@/features/feed/api/collections';
import type { CollectionsApi } from '@/features/feed/api/collections-contract';
import { createSampleCollectionsApi } from '@/features/feed/api/sample-collections-api';
import { useFeedUi } from '@/features/feed/lib/feed-ui-store';
import { useStoryUi } from '@/features/feed/lib/story-ui-store';
import { ProfilePage } from '@/features/profile/components/profile-page';
import { useSettingsStore } from '@/features/settings/lib/settings-store';
import { messages } from '@/i18n/messages';

const notifySuccess = vi.fn();
const notifyInfo = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifySuccess(content),
    error: vi.fn(),
    info: (content: unknown) => notifyInfo(content),
    dismiss: vi.fn(),
  },
}));

// A fresh sample collections store for each test.
const collections = vi.hoisted(() => ({ api: null as CollectionsApi | null }));
vi.mock('@/features/feed/api/collections', async (importOriginal) => ({
  ...(await importOriginal<typeof CollectionsModule>()),
  getCollectionsApi: () => collections.api!,
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/profile',
}));

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        <ProfilePage />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_AUTH_MOCK', 'true');
  collections.api = createSampleCollectionsApi();
  useSettingsStore.getState().reset();
  notifySuccess.mockClear();
  notifyInfo.mockClear();
});

describe('Account (your profile)', () => {
  it('shows who you are, with Edit profile and Settings going to Settings', () => {
    renderPage();
    expect(screen.getAllByRole('heading', { level: 1, name: 'Daniel Ubani' }).length).toBe(2);
    expect(screen.getAllByText('Medical doctor · Final FRCA').length).toBeGreaterThan(0);
    expect(screen.getAllByText('London, United Kingdom').length).toBeGreaterThan(0);
    const edit = screen.getAllByRole('link', { name: 'Edit profile' });
    expect(edit[0]!.getAttribute('href')).toBe('/settings/profile?from=profile');
    expect(screen.getByRole('link', { name: 'Settings' }).getAttribute('href')).toBe('/settings');
    expect(screen.getAllByText('followers').length).toBeGreaterThan(0);
  });

  it('opens the Share your profile popup', () => {
    renderPage();
    fireEvent.click(screen.getAllByRole('button', { name: 'Share profile' })[0]!);
    expect(useFeedUi.getState().overlay).toEqual({
      kind: 'share',
      target: { type: 'profile', id: 'me' },
    });
  });

  it('creates a post or a reel from the +', () => {
    renderPage();
    fireEvent.click(screen.getAllByRole('button', { name: 'Create' })[0]!);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Create reel' }));
    expect(useFeedUi.getState().overlay).toEqual({ kind: 'composer', mode: 'reel' });
  });

  it('adds to your story from the +, after Create post and Create reel', () => {
    useStoryUi.setState({ overlay: null });
    renderPage();
    fireEvent.click(screen.getAllByRole('button', { name: 'Create' })[0]!);
    const items = screen.getAllByRole('menuitem').map((item) => item.textContent);
    expect(items).toEqual(['Create post', 'Create reel', 'Add to your story']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add to your story' }));
    expect(useStoryUi.getState().overlay).toEqual({ kind: 'create' });
  });

  it('switches between Posts, Saved and About', () => {
    renderPage();
    const tabs = screen.getByRole('tablist', { name: 'Profile sections' });
    expect(
      within(tabs)
        .getAllByRole('tab')
        .map((tab) => tab.textContent),
    ).toEqual(['Posts', 'Saved', 'About']);
    expect(within(tabs).getByRole('tab', { name: 'Posts' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(
      within(screen.getByRole('list', { name: 'Posts' })).getAllByRole('listitem').length,
    ).toBeGreaterThan(1);

    fireEvent.keyDown(within(tabs).getByRole('tab', { name: 'Posts' }), { key: 'ArrowRight' });
    expect(within(tabs).getByRole('tab', { name: 'Saved' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.getByText('Nothing saved yet')).toBeTruthy();

    fireEvent.click(within(tabs).getByRole('tab', { name: 'About' }));
    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getByText('Final FRCA')).toBeTruthy();
    expect(within(panel).getByText('60 min')).toBeTruthy();
    expect(within(panel).getByText('Similar level to me')).toBeTruthy();
  });

  it('shows your sample collections with New, which makes one from your posts', async () => {
    renderPage();
    expect(await screen.findByRole('link', { name: 'Open the Reels collection' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'New collection' }));
    const dialog = await screen.findByRole('dialog', { name: 'New collection' });
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Mock orals' } });
    fireEvent.click((await within(dialog).findAllByRole('checkbox'))[0]!);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
    expect(
      await screen.findByRole('link', { name: 'Open the Mock orals collection' }),
    ).toBeTruthy();
    await waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Collection created' }),
      ),
    );
    expect(notifyInfo).not.toHaveBeenCalled();
  });
});
