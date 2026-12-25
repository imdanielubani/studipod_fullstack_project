import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthFlowStore } from '@/features/authentication/session/auth-flow-store';

import type * as AdministratorsApiModule from '../../api';
import type { InvitationsApi } from '../../api/contract';
import {
  createMockInvitationsApi,
  MOCK_INVITE_TOKENS,
} from '@tests/fixtures/administrator-management/mock-administrators-api';
import { AcceptInviteForm } from './accept-invite-form';

const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace, back: vi.fn() }),
  usePathname: () => '/accept-invite',
}));

let api: InvitationsApi;
vi.mock('../../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof AdministratorsApiModule>()),
  loadInvitationsApi: () => Promise.resolve(api),
}));

const PASSWORD = 'Bright lanterns 2026!';

function renderForm(token: string | null) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AcceptInviteForm token={token} />
    </QueryClientProvider>,
  );
}

function choosePassword() {
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: PASSWORD } });
  fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: PASSWORD } });
  fireEvent.click(screen.getByRole('button', { name: 'Set password' }));
}

beforeEach(() => {
  api = createMockInvitationsApi({ latencyMs: 0 });
  replace.mockReset();
  useAuthFlowStore.getState().setNotice(null);
});

describe('AcceptInviteForm', () => {
  it('welcomes the person and sends them to sign in once the password is set', async () => {
    renderForm(MOCK_INVITE_TOKENS.valid);
    expect(await screen.findByRole('heading', { name: 'Welcome, Kemi' })).toBeVisible();
    expect(screen.getByText(/Daniel Ubani invited you to join as Content Editor/)).toBeVisible();
    choosePassword();
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/sign-in'));
    expect(useAuthFlowStore.getState().notice).toBe('invite-accepted');
  });

  it('explains a link that doesn’t work', async () => {
    renderForm('not-a-real-token');
    expect(
      await screen.findByRole('heading', { name: 'This invitation link doesn’t work' }),
    ).toBeVisible();
  });

  it('explains a missing token without calling the server', () => {
    const validate = vi.spyOn(api, 'validateInvitation');
    renderForm(null);
    expect(
      screen.getByRole('heading', { name: 'This invitation link doesn’t work' }),
    ).toBeVisible();
    expect(validate).not.toHaveBeenCalled();
  });

  it('shows the password rule the server rejected', async () => {
    renderForm(MOCK_INVITE_TOKENS.policy);
    await screen.findByRole('heading', { name: /^Welcome, / });
    choosePassword();
    expect((await screen.findAllByText(/appeared in a data breach/)).length).toBeGreaterThan(0);
    expect(replace).not.toHaveBeenCalled();
  });
});
