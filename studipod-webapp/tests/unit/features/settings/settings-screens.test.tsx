import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as PartnersApiModule from '@/features/matching/api';
import { BlockPartnerDialog } from '@/features/matching/components/my-partners/partner-dialogs';
import { BlockedUsers } from '@/features/settings/components/sections/blocked-users';
import { DeleteAccount } from '@/features/settings/components/sections/delete-account';
import { PrivacySettings } from '@/features/settings/components/sections/privacy-settings';
import { ProfileSettings } from '@/features/settings/components/sections/profile-settings';
import { TermsSettings } from '@/features/settings/components/sections/terms-settings';
import { SettingsHome } from '@/features/settings/components/settings-page';
import { useSettingsStore } from '@/features/settings/lib/settings-store';
import { messages } from '@/i18n/messages';

const notifySuccess = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: { success: (content: unknown) => notifySuccess(content), dismiss: vi.fn() },
}));

// Blocked users reads and changes blocks through Find partners' API: the dev mock, at once.
vi.mock('@/features/matching/api', async (importOriginal) => {
  const actual = await importOriginal<typeof PartnersApiModule>();
  const { createMockPartnersApi } = await import('@/features/matching/api/mock-partners-api');
  const api = createMockPartnersApi({ latencyMs: 0, preview: () => 'default' });
  return { ...actual, loadPartnersApi: () => Promise.resolve(api) };
});

const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace, back: vi.fn() }),
  usePathname: () => '/settings',
}));

function renderWithIntl(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const lastToast = () =>
  notifySuccess.mock.calls.at(-1)?.[0] as { title: string; description?: string } | undefined;

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_AUTH_MOCK', 'true');
  useSettingsStore.getState().reset();
  notifySuccess.mockClear();
  replace.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('Profile', () => {
  it('clears the profession when the category changes (built-in sample)', async () => {
    // Without an API Settings keeps the sample; with one it reads the saved answers
    // (profile-location-live.test.tsx).
    vi.stubEnv('NEXT_PUBLIC_AUTH_MOCK', '');
    vi.stubEnv('NEXT_PUBLIC_API_URL', '');
    renderWithIntl(<ProfileSettings preview="default" />);
    expect(screen.getByText('Your profile is 90% complete')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Category/ }));
    fireEvent.click(await screen.findByRole('option', { name: 'Tech' }));
    expect(
      screen.getByText(
        'Your profession was cleared because you changed category. Choose one from Tech.',
      ),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByText('Choose a profession.')).toBeTruthy();
  });
});

describe('Privacy & visibility', () => {
  it('hides the online status straight away', () => {
    renderWithIntl(<PrivacySettings />);
    fireEvent.click(screen.getByRole('switch', { name: /When you’re online or last seen/ }));
    expect(lastToast()?.title).toBe('Online status hidden');
    expect(useSettingsStore.getState().privacy.showOnline).toBe(false);
  });

  it('shares Analytics with cookie settings', async () => {
    renderWithIntl(<TermsSettings />);
    expect(screen.getByText('Essential cookies are always on. Analytics are off.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Manage' }));
    const dialog = await screen.findByRole('dialog', { name: 'Cookie settings' });
    fireEvent.click(within(dialog).getByRole('switch', { name: /^Analytics/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save choices' }));
    await waitFor(() => expect(lastToast()?.title).toBe('Cookie choices saved'));
    expect(useSettingsStore.getState().cookies.analytics).toBe(true);
  });
});

describe('Blocked users', () => {
  it('lists blocked people from the server with where they were blocked', async () => {
    renderWithIntl(<BlockedUsers preview="default" />);
    expect(await screen.findByText('Lucas Moreau')).toBeTruthy();
    expect(screen.getByText(/from Find partners/)).toBeTruthy();
    expect(screen.getByText(/from Messages/)).toBeTruthy();
    expect(
      screen.getByText(
        'Blocked people can’t find you, message you or send you requests. They aren’t told. The StudiPod team is let know so they can check for problems.',
      ),
    ).toBeTruthy();
  });

  it('says in the block popup that they aren’t told and the StudiPod team is let know', () => {
    renderWithIntl(
      <BlockPartnerDialog
        partner={{ id: 'p1', name: 'Kwame Mensah', firstName: 'Kwame' }}
        onCancel={() => {}}
        onConfirm={() => {}}
      />,
    );
    const dialog = screen.getByRole('alertdialog', { name: 'Block Kwame Mensah?' });
    expect(
      within(dialog).getByText(
        /Kwame isn’t told\. The StudiPod team is let know so they can check for problems\./,
      ),
    ).toBeTruthy();
    expect(within(dialog).queryByText(/—/)).toBeNull();
  });

  it('unblocks someone and says any report is kept', async () => {
    renderWithIntl(<BlockedUsers preview="default" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Unblock Lucas Moreau' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Unblock Lucas Moreau?' });
    expect(
      within(dialog).getByText(
        /Any report you sent stays with our team, and so does the note that you blocked them\./,
      ),
    ).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Unblock' }));
    await waitFor(() => expect(lastToast()?.title).toBe('Lucas Moreau unblocked'));
    expect(screen.queryByText('Lucas Moreau')).toBeNull();
    expect(screen.getByText('Olivia Grant')).toBeTruthy();
  });

  it('shows the empty state', () => {
    renderWithIntl(<BlockedUsers preview="empty" />);
    expect(screen.getByText('You haven’t blocked anyone')).toBeTruthy();
  });
});

describe('Delete account', () => {
  it('asks StudiPod with a reason and the password, then can cancel', async () => {
    renderWithIntl(<DeleteAccount />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Ask to delete my account' }, { timeout: 3_000 }),
    );
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete your account?' });
    const send = within(dialog).getByRole('button', { name: 'Send request' });

    fireEvent.click(send);
    expect(within(dialog).getByText('Choose a reason.')).toBeTruthy();
    expect(within(dialog).getByText('Enter your password.')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: /^Why are you leaving\?/ }));
    fireEvent.click(screen.getByRole('option', { name: 'I passed my exam' }));
    fireEvent.change(within(dialog).getByLabelText('Your password'), {
      target: { value: 'wrong' },
    });
    fireEvent.click(send);
    expect(
      await within(dialog).findByText('Password is incorrect.', {}, { timeout: 3_000 }),
    ).toBeTruthy();

    fireEvent.change(within(dialog).getByLabelText('Your password'), {
      target: { value: 'Password123' },
    });
    fireEvent.click(send);
    expect(await screen.findByText('Your request is with us', {}, { timeout: 3_000 })).toBeTruthy();
    expect(lastToast()?.title).toBe('Request sent');
    expect(screen.getByText('I passed my exam')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel request' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Cancel your request?' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel request' }));
    await waitFor(() => expect(lastToast()?.title).toBe('Request cancelled'), { timeout: 3_000 });
    expect(
      await screen.findByRole('button', { name: 'Ask to delete my account' }, { timeout: 3_000 }),
    ).toBeTruthy();
  });
});

describe('Settings on phones', () => {
  it('shows the menu with every group and Log out', () => {
    globalThis.__mediaMatches = false;
    renderWithIntl(<SettingsHome preview="default" />);
    for (const group of ['Account', 'Preferences', 'Billing & data', 'Help']) {
      expect(screen.getByRole('navigation', { name: group })).toBeTruthy();
    }
    expect(screen.getByRole('link', { name: 'Delete account' }).getAttribute('href')).toBe(
      '/settings/delete-account',
    );
    expect(screen.getByRole('button', { name: 'Log out' })).toBeTruthy();
  });

  it('shows the skeleton while loading', () => {
    renderWithIntl(<SettingsHome preview="loading" />);
    expect(screen.getByRole('status', { name: '' })).toBeTruthy();
    expect(screen.getByText('Loading your settings')).toBeTruthy();
  });
});
