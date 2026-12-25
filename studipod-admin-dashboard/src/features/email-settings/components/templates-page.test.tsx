import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@tests/support/examination-management/test-utils';
import { ApiError } from '@/services/http/api-error';

import type * as ApiModule from '../api';
import type { EmailSettingsApi } from '../api/contract';
import { createMockEmailSettingsApi } from '@tests/fixtures/email-settings/mock-email-settings-api';
import { EmailTemplatesPage } from './templates-page';

const replace = vi.fn();
let search = '';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace, back: vi.fn() }),
  usePathname: () => '/settings/email-templates',
  useSearchParams: () => new URLSearchParams(search),
}));

let api: EmailSettingsApi;
vi.mock('../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadEmailSettingsApi: () => Promise.resolve(api),
}));

// Page tests render the whole screen with the query cache; allow for a busy machine.
vi.setConfig({ testTimeout: 15_000 });

beforeEach(() => {
  search = '';
  replace.mockReset();
  api = createMockEmailSettingsApi({ latencyMs: 0 });
  signInWith(['emails.view']);
});

describe('EmailTemplatesPage', () => {
  it('lists the candidate emails by group with the branding summary', async () => {
    renderWithQueries(<EmailTemplatesPage />);

    expect(await screen.findByRole('region', { name: 'Sign-up and sign-in' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Your account' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Catalogue requests' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Alerts for Super Admins' })).toBeNull();
    expect(screen.getByRole('link', { name: /^Verify email(?! reminder)/ })).toHaveAttribute(
      'href',
      '/settings/email-templates/candidate.verify-email',
    );
    expect(screen.getByRole('link', { name: /Verify email reminder/ })).toHaveAttribute(
      'href',
      '/settings/email-templates/candidate.verify-email-reminder',
    );
    expect(screen.getByRole('link', { name: /Email verified/ })).toHaveAttribute(
      'href',
      '/settings/email-templates/candidate.account-verified',
    );
    expect(await screen.findByText('02013303366')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Edit branding' })).toHaveAttribute(
      'href',
      '/settings/email-templates/branding/candidate',
    );
  });

  it('shows the staff emails from the address and switches tabs through it', async () => {
    search = 'audience=staff';
    renderWithQueries(<EmailTemplatesPage />);

    expect(await screen.findByRole('region', { name: 'Alerts for Super Admins' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Staff (admin) · 8' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Candidates (webapp) · 15' }));
    expect(replace).toHaveBeenCalledWith('/settings/email-templates', { scroll: false });
  });

  it('marks customised emails with who changed them', async () => {
    const detail = await api.getTemplate('candidate.password-reset');
    await api.saveTemplate('candidate.password-reset', {
      ...Object.fromEntries(detail.fields.map((field) => [field.key, field.value])),
      heading: 'Choose a new password',
    });
    renderWithQueries(<EmailTemplatesPage />);

    const row = await screen.findByRole('link', { name: /Reset password/ });
    expect(within(row).getByText('Customised')).toBeTruthy();
    expect(within(row).getByText(/Edited by Daniel Ubani/)).toBeTruthy();
  });

  it('offers a retry when the list fails', async () => {
    const real = api.listTemplates.bind(api);
    api.listTemplates = vi
      .fn(real)
      .mockRejectedValueOnce(
        new ApiError({ status: 500, code: 'SERVER_ERROR', message: 'x', requestId: 'req_9' }),
      );
    renderWithQueries(<EmailTemplatesPage />);
    expect(await screen.findByText('We couldn’t load the emails')).toBeTruthy();
    expect(screen.getByText(/quote reference req_9/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText('We couldn’t load the emails')).toBeNull());
  });

  it('explains the missing permission', () => {
    signInWith(['users.view']);
    renderWithQueries(<EmailTemplatesPage />);
    expect(screen.getByText('You don’t have access to this page')).toBeTruthy();
  });
});
