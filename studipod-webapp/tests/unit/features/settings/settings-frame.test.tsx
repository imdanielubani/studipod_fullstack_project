import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SettingsFrame } from '@/features/settings/components/settings-frame';
import { SettingsCard } from '@/features/settings/components/settings-ui';
import { messages } from '@/i18n/messages';

let pathname = '/settings/blocked-users';
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => pathname,
}));

function renderFrame(ui: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        <SettingsFrame>{ui}</SettingsFrame>
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_AUTH_MOCK', 'true');
  pathname = '/settings/blocked-users';
});

describe('SettingsFrame', () => {
  it('gives a setting "‹ Settings", its name, its banner and the side menu', () => {
    renderFrame(<p>Body</p>);
    expect(screen.getByRole('link', { name: 'Settings' }).getAttribute('href')).toBe('/settings');
    // Blocked users is titled Muted and blocked (design 20B · Feed): it lists Feed mutes too.
    // One h1 for every size: phones keep it for screen readers (the top bar shows the name).
    expect(screen.getAllByRole('heading', { level: 1, name: 'Muted and blocked' }).length).toBe(1);
    expect(screen.getByRole('heading', { level: 2, name: 'Muted and blocked' })).toBeTruthy();
    expect(
      screen.getByText('People you muted in the feed and people you blocked. Nobody is told.'),
    ).toBeTruthy();

    const menu = screen.getByRole('navigation', { name: 'Settings sections' });
    const current = within(menu).getByRole('link', { name: 'Blocked users' });
    expect(current.getAttribute('aria-current')).toBe('page');
    expect(within(menu).getByRole('link', { name: 'Delete account' }).className).toContain(
      'text-danger-fg',
    );
    expect(screen.getByText('Body')).toBeTruthy();
  });

  it('turns cards into the panel’s rows and hides a heading that repeats the page', () => {
    renderFrame(
      <>
        <SettingsCard title="Muted and blocked" titleId="a">
          <p>List</p>
        </SettingsCard>
        <SettingsCard title="Who can message you" titleId="b">
          <p>Choice</p>
        </SettingsCard>
      </>,
    );
    const rows = document.querySelectorAll('[data-settings-row]');
    expect(rows.length).toBe(2);
    expect(rows[0]!.querySelector('.sr-only h2')?.textContent).toBe('Muted and blocked');
    expect(rows[1]!.querySelector('.sr-only')).toBeNull();
  });

  it('leaves the Settings home to draw its own page', () => {
    pathname = '/settings';
    renderFrame(<p>Home</p>);
    expect(screen.queryByRole('navigation', { name: 'Settings sections' })).toBeNull();
    expect(screen.getByText('Home')).toBeTruthy();
  });
});
