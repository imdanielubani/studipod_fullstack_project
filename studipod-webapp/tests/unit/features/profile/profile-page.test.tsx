import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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

  it('copies the profile link when sharing', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.assign(navigator, { clipboard: { writeText } });
    renderPage();
    fireEvent.click(screen.getAllByRole('button', { name: 'Share profile' })[0]!);
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/profile`);
    await vi.waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Profile link copied' }),
      ),
    );
  });

  it('switches between Posts, Questions, Saved and About', () => {
    renderPage();
    const tabs = screen.getByRole('tablist', { name: 'Profile sections' });
    const posts = within(tabs).getByRole('tab', { name: 'Posts' });
    expect(posts.getAttribute('aria-selected')).toBe('true');
    expect(
      within(screen.getByRole('list', { name: 'Posts' })).getAllByRole('listitem'),
    ).toHaveLength(6);

    fireEvent.click(within(tabs).getByRole('tab', { name: 'Questions' }));
    const questions = screen.getByRole('list', { name: 'Questions' });
    expect(within(questions).getAllByRole('listitem')).toHaveLength(1);

    fireEvent.keyDown(within(tabs).getByRole('tab', { name: 'Questions' }), { key: 'ArrowRight' });
    expect(within(tabs).getByRole('tab', { name: 'Saved' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.getByText('Only you can see what you’ve saved.')).toBeTruthy();

    fireEvent.click(within(tabs).getByRole('tab', { name: 'About' }));
    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getByText('Preparing for')).toBeTruthy();
    expect(within(panel).getByText('60 minutes')).toBeTruthy();
  });

  it('says highlights are coming when you add one', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'New highlight' }));
    expect(notifyInfo).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Highlights are coming soon' }),
    );
  });
});
