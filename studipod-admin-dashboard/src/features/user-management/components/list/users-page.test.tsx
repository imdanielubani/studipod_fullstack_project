import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { signInWith } from '@tests/support/examination-management/test-utils';
import { ApiError } from '@/services/http/api-error';

import type * as UsersApiModule from '../../api';
import type {
  DeactivationRequest,
  UserFilterOptions,
  UserList,
  UserRow,
  UsersApi,
} from '../../api/contract';
import { UsersPage } from './users-page';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/users',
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

const api: { [K in keyof UsersApi]: ReturnType<typeof vi.fn<UsersApi[K]>> } = {
  listUsers: vi.fn(),
  filterOptions: vi.fn(),
  deactivationRequests: vi.fn(),
  getUser: vi.fn(),
  startAction: vi.fn(),
  resendCode: vi.fn(),
  confirmAction: vi.fn(),
  hideContact: vi.fn(),
  declineDeactivation: vi.fn(),
  changePlan: vi.fn(),
};
vi.mock('../../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof UsersApiModule>()),
  loadUsersApi: () => Promise.resolve(api),
}));

function row(overrides: Partial<UserRow> = {}): UserRow {
  return {
    id: 'u1',
    reference: 'usr_2f81c0aa',
    name: 'Tunde Bakare',
    initials: 'TB',
    photoUrl: null,
    maskedEmail: 't•••@g•••.com',
    profession: 'Software engineer',
    educationLevel: 'Bachelor’s degree',
    country: { code: 'NG', name: 'Nigeria' },
    plan: 'free',
    status: 'active',
    lastActiveAt: null,
    isOnline: true,
    ...overrides,
  };
}

function page(items: UserRow[], overrides: Partial<UserList> = {}): UserList {
  return {
    items,
    total: items.length,
    page: 1,
    pageSize: 8,
    counts: { all: 12480, suspended: 41, blocked: 12, deactivation: 1 },
    stats: { activeThisMonth: 9812, pendingVerification: 126, suspended: 41 },
    ...overrides,
  };
}

const OPTIONS: UserFilterOptions = {
  countries: [{ value: 'BG', label: 'Bulgaria' }],
  exams: [{ value: 'usmle-1', label: 'USMLE Step 1' }],
  professions: [{ value: 'doctor', label: 'Medical doctor' }],
  educationLevels: [{ value: 'masters', label: 'Master’s degree' }],
  blockReasons: [{ value: 'scam-or-fraud', label: 'Scam or fraud' }],
};

const REQUEST: DeactivationRequest = {
  userId: 'u9',
  reference: 'usr_b65f18d4',
  name: 'Bilal Ahmed',
  firstName: 'Bilal',
  initials: 'BA',
  photoUrl: null,
  maskedEmail: 'b•••@h•••.com',
  reason: 'I passed my exam',
  details: null,
  plan: 'free',
  requestedAt: new Date(Date.now() - 19 * 86_400_000).toISOString(),
  answerBy: new Date(Date.now() + 11 * 86_400_000).toISOString(),
  daysLeft: 11,
  isUrgent: true,
  openTickets: [],
};

function renderPage(ui: ReactElement = <UsersPage />) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  push.mockReset();
  notifySuccess.mockReset();
  api.listUsers.mockImplementation(async ({ tab }) =>
    tab === 'suspended'
      ? page(
          Array.from({ length: 8 }, (_, n) =>
            row({ id: `s${n}`, name: `Suspended ${n}`, status: 'suspended' }),
          ),
          { total: 41 },
        )
      : page([row(), row({ id: 'u9', name: 'Bilal Ahmed', status: 'deactivation-requested' })], {
          total: 12480,
        }),
  );
  api.filterOptions.mockResolvedValue(OPTIONS);
  api.deactivationRequests.mockResolvedValue([REQUEST]);
  signInWith(['users.view', 'users.manage']);
});

describe('All users', () => {
  it('shows the users, the tab counts and the header numbers', async () => {
    renderPage();
    const table = await screen.findByRole('table', { name: 'Users' });
    expect(within(table).getByRole('link', { name: 'Tunde Bakare' })).toHaveAttribute(
      'href',
      '/users/u1',
    );
    expect(screen.getByRole('tab', { name: 'All · 12,480' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByText('12,480 users')).toBeInTheDocument();
    expect(screen.getByText('9,812')).toBeInTheDocument();
    expect(screen.queryByText('Pending verification')).toBeNull();
    expect(screen.getByText('Showing 1–2 of 12,480 users')).toBeInTheDocument();
  });

  it('shows each candidate’s profile photo over their initials', async () => {
    const photo = 'https://media.studipod.com/users/u1/photo-new.webp';
    api.listUsers.mockResolvedValue(
      page([row({ photoUrl: photo }), row({ id: 'u9', name: 'Bilal Ahmed', initials: 'BA' })]),
    );
    renderPage();
    const table = await screen.findByRole('table', { name: 'Users' });
    const photos = table.querySelectorAll('img[src^="https://media.studipod.com/"]');
    expect(photos).toHaveLength(1);
    expect(photos[0]).toHaveAttribute('src', photo);
    expect(within(table).getByText('TB')).toBeInTheDocument();
    expect(within(table).getByText('BA')).toBeInTheDocument();
  });

  it('switches to the Suspended tab', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('tab', { name: 'Suspended · 41' }));
    await waitFor(() =>
      expect(api.listUsers).toHaveBeenCalledWith(expect.objectContaining({ tab: 'suspended' })),
    );
    expect(
      await screen.findByText(
        'Showing 1–8 of 41 suspended users · suspended automatically by the safety rules',
      ),
    ).toBeInTheDocument();
  });

  it('searches and explains when nothing matches', async () => {
    renderPage();
    await screen.findByRole('table', { name: 'Users' });
    api.listUsers.mockResolvedValue(page([], { total: 0 }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search users' }), {
      target: { value: 'zoe@mail.com' },
    });
    expect(await screen.findByText('No users match “zoe@mail.com”')).toBeInTheDocument();
    expect(api.listUsers).toHaveBeenCalledWith(
      expect.objectContaining({ search: 'zoe@mail.com', page: 1 }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    await waitFor(() =>
      expect(screen.getByRole('searchbox', { name: 'Search users' })).toHaveValue(''),
    );
  });

  it('applies filters and counts them on the button', async () => {
    renderPage();
    await screen.findByRole('table', { name: 'Users' });
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    const dialog = await screen.findByRole('dialog', { name: 'Filter users' });
    await waitFor(() => expect(within(dialog).getByLabelText('Country')).not.toBeDisabled());
    // Nothing to clear yet: Clear all waits until a filter is chosen.
    expect(within(dialog).getByRole('button', { name: 'Clear all' })).toBeDisabled();
    api.listUsers.mockResolvedValue(page([row({ name: 'Lena Petrov' })], { total: 1 }));
    fireEvent.change(within(dialog).getByLabelText('Country'), { target: { value: 'BG' } });
    expect(within(dialog).getByRole('button', { name: 'Clear all' })).toBeEnabled();
    const show = await within(dialog).findByRole('button', { name: 'Show 1 user' });
    fireEvent.click(show);
    expect(await screen.findByRole('button', { name: 'Filters · 1' })).toBeInTheDocument();
    expect(api.listUsers).toHaveBeenCalledWith(
      expect.objectContaining({ filters: expect.objectContaining({ country: 'BG' }) }),
    );
    expect(await screen.findByText('Showing 1 of 1 user · Bulgaria')).toBeInTheDocument();
  });

  it('blocks from the row menu: details first, then the emailed code', async () => {
    api.startAction.mockResolvedValue({
      challengeId: 'chl_1',
      maskedEmail: 'd••••@studipod.com',
      codeExpiresAt: new Date(Date.now() + 600_000).toISOString(),
      resendAvailableAt: new Date(Date.now() + 45_000).toISOString(),
    });
    renderPage();
    const table = await screen.findByRole('table', { name: 'Users' });
    fireEvent.click(within(table).getByRole('button', { name: 'Actions for Tunde Bakare' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Block' }));

    const dialog = await screen.findByRole('dialog', { name: 'Block Tunde Bakare?' });
    await waitFor(() =>
      expect(within(dialog).getByLabelText('Reason category')).toHaveValue('scam-or-fraud'),
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(within(dialog).getByText('Add details before you continue.')).toBeInTheDocument();
    expect(api.startAction).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText('Details (required)'), {
      target: { value: 'Asked other candidates for money (RPT-2057).' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(
      await screen.findByRole('dialog', { name: 'Enter the code we emailed you' }),
    ).toBeInTheDocument();
    expect(api.startAction).toHaveBeenCalledWith('u1', {
      action: 'block',
      category: 'scam-or-fraud',
      reason: 'Asked other candidates for money (RPT-2057).',
    });
    expect(screen.getByText(/to confirm blocking Tunde Bakare\./)).toBeInTheDocument();
  });

  it('offers only View profile without users.manage', async () => {
    signInWith(['users.view']);
    renderPage();
    const table = await screen.findByRole('table', { name: 'Users' });
    fireEvent.click(within(table).getByRole('button', { name: 'Actions for Tunde Bakare' }));
    const menu = screen.getByRole('menu', { name: 'Actions for Tunde Bakare' });
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['View profile']);
  });

  it('says when no one has signed up yet', async () => {
    api.listUsers.mockResolvedValue(
      page([], {
        counts: { all: 0, suspended: 0, blocked: 0, deactivation: 0 },
        stats: { activeThisMonth: 0, pendingVerification: 0, suspended: 0 },
      }),
    );
    renderPage();
    expect(await screen.findByText('No one has signed up yet')).toBeInTheDocument();
    expect(screen.getByText('No users yet')).toBeInTheDocument();
  });

  it('explains a failed load with the reference and retries', async () => {
    api.listUsers.mockRejectedValue(
      new ApiError({ status: 500, code: 'INTERNAL', message: 'x', requestId: 'err_u10c9' }),
    );
    renderPage();
    expect(await screen.findByText('We couldn’t load users')).toBeInTheDocument();
    expect(
      screen.getByText(
        'No account was changed. Try again. If it keeps happening, quote reference err_u10c9.',
      ),
    ).toBeInTheDocument();
    api.listUsers.mockResolvedValue(page([row()]));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('table', { name: 'Users' })).toBeInTheDocument();
  });

  it('explains when the administrator has no access', async () => {
    signInWith(['dashboard.view']);
    renderPage();
    expect(screen.getByText('You don’t have access to this page')).toBeInTheDocument();
    expect(api.listUsers).not.toHaveBeenCalled();
  });
});

describe('Account deactivation', () => {
  async function openReview() {
    renderPage();
    fireEvent.click(await screen.findByRole('tab', { name: 'Account deactivation · 1' }));
    const table = await screen.findByRole('table', { name: 'Deactivation requests' });
    expect(within(table).getByText('11 days left')).toBeInTheDocument();
    expect(screen.getByText(/Showing 1 of 1 request · every request/)).toBeInTheDocument();
    fireEvent.click(within(table).getByRole('button', { name: 'Bilal Ahmed' }));
    return screen.findByRole('dialog', { name: 'Bilal Ahmed’s deactivation request' });
  }

  it('explains why a request with an open ticket can’t be approved yet', async () => {
    api.deactivationRequests.mockResolvedValue([{ ...REQUEST, openTickets: ['TCK-8851'] }]);
    const review = await openReview();
    expect(within(review).getByText('TCK-8851')).toBeInTheDocument();
    fireEvent.click(within(review).getByRole('button', { name: 'Approve deactivation' }));
    const blocked = await screen.findByRole('alertdialog', {
      name: 'Bilal Ahmed can’t be deactivated yet',
    });
    expect(within(blocked).getByText('1 support ticket is still open')).toBeInTheDocument();
    expect(
      within(blocked).getByText(
        'TCK-8851 is still open. Close it in Support first, then come back.',
      ),
    ).toBeInTheDocument();
  });

  it('asks the backend too and shows what it says is still open', async () => {
    api.startAction.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'DEACTIVATION_BLOCKED',
        message: 'x',
        requestId: 'r',
        meta: { openTickets: ['TCK-9000'] },
      }),
    );
    const review = await openReview();
    fireEvent.click(within(review).getByRole('button', { name: 'Approve deactivation' }));
    const approve = await screen.findByRole('dialog', {
      name: 'Deactivate Bilal Ahmed’s account?',
    });
    fireEvent.change(within(approve).getByLabelText('Reason (required)'), {
      target: { value: 'They asked for it.' },
    });
    fireEvent.click(within(approve).getByRole('button', { name: 'Continue' }));
    expect(
      await screen.findByText('TCK-9000 is still open. Close it in Support first, then come back.'),
    ).toBeInTheDocument();
  });

  it('declines with a message', async () => {
    api.declineDeactivation.mockResolvedValue();
    const review = await openReview();
    fireEvent.click(within(review).getByRole('button', { name: 'Decline' }));
    const decline = await screen.findByRole('dialog', { name: 'Decline this request?' });
    fireEvent.click(within(decline).getByRole('button', { name: 'Decline request' }));
    expect(within(decline).getByText('Write a message before you continue.')).toBeInTheDocument();

    fireEvent.change(within(decline).getByLabelText('Message to Bilal (required)'), {
      target: { value: 'You asked us to cancel this request.' },
    });
    fireEvent.click(within(decline).getByRole('button', { name: 'Decline request' }));
    await waitFor(() =>
      expect(api.declineDeactivation).toHaveBeenCalledWith(
        'u9',
        'You asked us to cancel this request.',
      ),
    );
    await waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Request declined',
          description: 'Bilal was told by email.',
        }),
      ),
    );
  });

  it('says when there are no requests', async () => {
    api.deactivationRequests.mockResolvedValue([]);
    renderPage();
    fireEvent.click(await screen.findByRole('tab', { name: 'Account deactivation · 1' }));
    expect(await screen.findByText('No deactivation requests')).toBeInTheDocument();
  });
});
