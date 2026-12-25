import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { signInWith } from '@tests/support/examination-management/test-utils';
import type * as RolesApiModule from '@/features/role-management/api';
import type { RolesApi } from '@/features/role-management/api/contract';
import { createMockRolesApi } from '@tests/fixtures/role-management/mock-roles-api';

import type * as AdministratorsApiModule from '../api';
import type { AdministratorsApi } from '../api/contract';
import { createMockAdministratorsApi } from '@tests/fixtures/administrator-management/mock-administrators-api';
import {
  MOCK_TEAM_CODE,
  MockTeamStore,
} from '@tests/fixtures/administrator-management/mock-team-store';
import { AdministratorDetailPage } from './detail/administrator-detail-page';
import { checkInvite } from './list/invite-dialog';
import { AdministratorsPage } from './list/administrators-page';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/administrators',
}));

const notifySuccess = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifySuccess(content),
    info: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
    dismiss: vi.fn(),
  },
}));

let api: AdministratorsApi;
let roles: RolesApi;
vi.mock('../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof AdministratorsApiModule>()),
  loadAdministratorsApi: () => Promise.resolve(api),
}));
vi.mock('@/features/role-management/api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof RolesApiModule>()),
  loadRolesApi: () => Promise.resolve(roles),
}));

function renderPage(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

function typeCode(code: string) {
  fireEvent.paste(screen.getByLabelText('Digit 1 of 6'), {
    clipboardData: { getData: () => code },
  });
}

beforeEach(() => {
  const store = new MockTeamStore();
  api = createMockAdministratorsApi({ latencyMs: 0, store });
  roles = createMockRolesApi({ latencyMs: 0, store });
  push.mockReset();
  notifySuccess.mockReset();
  signInWith(['admins.view', 'admins.manage', 'audit.view']);
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});

describe('AdministratorsPage', () => {
  it('lists everyone with counts per status and links to each person', async () => {
    renderPage(<AdministratorsPage />);
    const table = await screen.findByRole('table', { name: 'Administrators' });
    expect(within(table).getByRole('link', { name: 'Tunde Bakare' })).toHaveAttribute(
      'href',
      '/administrators/adm-tunde',
    );
    expect(screen.getByRole('tab', { name: 'All · 9' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Invited · 2' })).toBeInTheDocument();
    expect(screen.getByText('Showing 9 of 9 administrators')).toBeInTheDocument();
  });

  it('filters by status and explains an empty search', async () => {
    renderPage(<AdministratorsPage />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Suspended · 1' }));
    expect(await screen.findByText('Showing 1 of 1 administrator')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Fatima Bello' }).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('tab', { name: 'All · 9' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search administrators' }), {
      target: { value: 'nobody at all' },
    });
    expect(await screen.findByText('No administrators match “nobody at all”')).toBeInTheDocument();
  });

  it('hides the invite button without admins.manage', async () => {
    signInWith(['admins.view']);
    renderPage(<AdministratorsPage />);
    await screen.findByRole('table', { name: 'Administrators' });
    expect(screen.queryByRole('button', { name: 'Invite a user' })).not.toBeInTheDocument();
  });

  it('shows no data to people without admins.view', () => {
    signInWith(['users.view']);
    renderPage(<AdministratorsPage />);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('invites someone after the emailed code', async () => {
    renderPage(<AdministratorsPage />);
    await screen.findByRole('table', { name: 'Administrators' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Invite a user' })[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Invite a user' });
    fireEvent.change(within(dialog).getByLabelText('First name'), { target: { value: 'Zainab' } });
    fireEvent.change(within(dialog).getByLabelText('Last name'), { target: { value: 'Lawal' } });
    fireEvent.change(within(dialog).getByLabelText('Work email'), {
      target: { value: 'zainab.lawal@studipod.com' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Role/ }));
    fireEvent.click(await within(dialog).findByRole('option', { name: 'Moderator' }));
    expect(within(dialog).getByRole('button', { name: 'Role Moderator' })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));

    await screen.findByText('Enter the code we emailed you');
    typeCode(MOCK_TEAM_CODE);
    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }));
    await waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Invitation sent to Zainab Lawal' }),
      ),
    );
    expect(await screen.findByRole('tab', { name: 'Invited · 3' })).toBeInTheDocument();
  });
});

describe('checkInvite', () => {
  it('asks for names, a StudiPod work email and a role', () => {
    expect(
      checkInvite({ firstName: '', lastName: ' ', email: 'a@gmail.com', roleId: '' }),
    ).toMatchObject({
      firstName: expect.any(String),
      lastName: expect.any(String),
      email: expect.any(String),
      roleId: expect.any(String),
    });
    expect(
      checkInvite({
        firstName: 'Zainab',
        lastName: 'Lawal',
        email: 'zainab.lawal@studipod.com',
        roleId: 'r1',
      }),
    ).toEqual({});
  });
});

describe('AdministratorDetailPage', () => {
  it('shows the profile, permissions, sessions and a link to the audit log', async () => {
    renderPage(<AdministratorDetailPage id="adm-tunde" />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Tunde Bakare' })).toBeVisible();
    expect(screen.getByRole('link', { name: /See all/ })).toHaveAttribute(
      'href',
      '/audit-logs?administratorId=adm-tunde',
    );
    expect(screen.getAllByRole('button', { name: 'Suspend' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Change role' }).length).toBeGreaterThan(0);
    expect(screen.queryAllByRole('button', { name: 'Reactivate' })).toHaveLength(0);
  });

  it('offers no actions on your own page', async () => {
    renderPage(<AdministratorDetailPage id="adm-daniel" />);
    await screen.findByRole('heading', { level: 1, name: 'Daniel Ubani' });
    for (const name of ['Suspend', 'Change role', 'Remove']) {
      expect(screen.queryAllByRole('button', { name })).toHaveLength(0);
    }
  });

  it('offers resend and revoke for an invitation', async () => {
    renderPage(<AdministratorDetailPage id="adm-kemi" />);
    await screen.findByRole('heading', { level: 1, name: 'Kemi Adeyemi' });
    expect(screen.getAllByRole('button', { name: 'Resend invitation' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Revoke invitation' }).length).toBeGreaterThan(0);
  });

  it('hides every action without admins.manage', async () => {
    signInWith(['admins.view']);
    renderPage(<AdministratorDetailPage id="adm-tunde" />);
    await screen.findByRole('heading', { level: 1, name: 'Tunde Bakare' });
    expect(screen.queryAllByRole('button', { name: 'Suspend' })).toHaveLength(0);
    expect(screen.queryByRole('link', { name: /See all/ })).not.toBeInTheDocument();
  });

  it('suspends with a reason and the emailed code', async () => {
    renderPage(<AdministratorDetailPage id="adm-tunde" />);
    await screen.findByRole('heading', { level: 1, name: 'Tunde Bakare' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Suspend' })[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Suspend Tunde Bakare?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(await within(dialog).findByText('Enter a reason before you continue.')).toBeVisible();
    fireEvent.change(within(dialog).getByLabelText('Reason (required)'), {
      target: { value: 'On leave' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));
    const codeDialog = await screen.findByRole('dialog', { name: 'Enter the code we emailed you' });
    typeCode(MOCK_TEAM_CODE);
    fireEvent.click(within(codeDialog).getByRole('button', { name: 'Suspend' }));
    expect(await screen.findAllByRole('button', { name: 'Reactivate' })).not.toHaveLength(0);
  });

  it('explains a missing administrator', async () => {
    renderPage(<AdministratorDetailPage id="adm-nobody" />);
    expect(await screen.findByText('We couldn’t find this administrator')).toBeVisible();
  });
});
