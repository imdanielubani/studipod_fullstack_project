import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GROUPS_ERROR_CODES, type GroupsApi } from '@/features/groups/api';
import { createMockGroupsApi } from '../../../support/mocks/groups/mock-groups-api';
import { resetMockGroupsState } from '../../../support/mocks/groups/mock-groups-state';
import { GroupDetailScreen } from '@/features/groups/components/group-detail-screen';
import { GroupsPage } from '@/features/groups/components/groups-page';
import { messages } from '@/i18n/messages';
import { ApiError } from '@/lib/api/api-error';
import { useSessionStore } from '@/stores/session-store';

const notifySuccess = vi.fn();
const notifyError = vi.fn();
const notifyInfo = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifySuccess(content),
    error: (content: unknown) => notifyError(content),
    info: (content: unknown) => notifyInfo(content),
    warning: vi.fn(),
    dismiss: vi.fn(),
  },
}));

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/groups',
  useParams: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}));

let api: GroupsApi;
vi.mock('@/features/groups/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadGroupsApi: () => Promise.resolve(api),
}));

vi.mock('@/features/examinations/hooks/use-exams', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useMyExams: () => ({
    data: [
      { id: 'gb-final-frca', name: 'Final FRCA' },
      { id: 'gb-fficm-final', name: 'FFICM Final' },
    ],
    isSuccess: true,
  }),
}));

function signIn(plan: 'free' | 'plus') {
  useSessionStore.setState({
    session: {
      accessToken: 'token',
      accessTokenExpiresAt: '2030-01-01T00:00:00.000Z',
      candidate: {
        id: '0192f0c4-0000-7000-8000-000000000001',
        email: 'daniel.ubani@nhs.net',
        firstName: 'Daniel',
        lastName: 'Ubani',
        emailVerified: true,
        onboardingCompleted: true,
        homeIntroSeen: true,
        plan,
      },
    },
  } as never);
}

function Providers({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
}

const renderWith = (node: ReactNode) => render(<Providers>{node}</Providers>);

beforeEach(() => {
  resetMockGroupsState();
  signIn('plus');
  api = createMockGroupsApi({ latencyMs: 0 });
  push.mockClear();
  notifySuccess.mockClear();
  notifyError.mockClear();
  notifyInfo.mockClear();
});

afterEach(() => {
  useSessionStore.setState({ session: null } as never);
});

describe('Groups page', () => {
  it('lists my groups with roles, members out of 50 and Suspended', async () => {
    renderWith(<GroupsPage initialTab="mine" />);
    const list = await screen.findByRole('list', { name: 'Your groups' });
    const pharmacology = within(list)
      .getByRole('link', { name: /Pharmacology/ })
      .closest('li');
    expect(pharmacology).toBeTruthy();
    expect(within(pharmacology as HTMLElement).getByText('Admin')).toBeTruthy();
    expect(within(list).getAllByText(/of 50 members/).length).toBeGreaterThan(2);
    expect(within(list).getByText('Suspended')).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Invitations/ })).toBeTruthy();
  });

  it('explains Plus when a Free candidate chooses Create group', async () => {
    signIn('free');
    renderWith(<GroupsPage initialTab="mine" />);
    await screen.findByRole('list', { name: 'Your groups' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Create group' })[0] as HTMLElement);
    expect(await screen.findByText('Creating groups is a Plus feature')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'See plans' }).getAttribute('href')).toBe(
      '/settings/plan-and-billing/plans',
    );
  });

  it('opens the create form for a Plus candidate', async () => {
    renderWith(<GroupsPage initialTab="mine" />);
    await screen.findByRole('list', { name: 'Your groups' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Create group' })[0] as HTMLElement);
    expect(await screen.findByRole('heading', { name: 'Create a group' })).toBeTruthy();
  });

  it('accepts an invitation from the Invitations tab', async () => {
    renderWith(<GroupsPage initialTab="invitations" />);
    const list = await screen.findByRole('list', { name: 'Invitations waiting for you' });
    expect(within(list).getByText(/Invited by Ben Turner/)).toBeTruthy();
    fireEvent.click(within(list).getByRole('button', { name: 'Accept' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalled());
    expect(await screen.findByText('No invitations')).toBeTruthy();
  });

  it('joins an open group from Discover and filters by exam', async () => {
    renderWith(<GroupsPage initialTab="discover" />);
    const list = await screen.findByRole('list', { name: 'Open groups' });
    fireEvent.click(within(list).getByRole('button', { name: /Join .*Physics/i }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('radio', { name: 'FFICM Final' }));
    await waitFor(() =>
      expect(
        within(screen.getByRole('list', { name: 'Open groups' })).queryByText(/Physics/),
      ).toBeNull(),
    );
  });

  it('shows Try again when the groups can’t load', async () => {
    api = {
      ...createMockGroupsApi({ latencyMs: 0 }),
      mine: () => Promise.reject(new ApiError({ status: 500, code: 'boom', message: 'No' })),
    };
    renderWith(<GroupsPage initialTab="mine" />);
    // One retry first (about a second), then the error.
    expect(
      await screen.findByText('We couldn’t load your groups', {}, { timeout: 4000 }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});

describe('a group’s page', () => {
  it('gives the owner Invite partners, Edit and member options', async () => {
    renderWith(<GroupDetailScreen groupId="g-pharmacology-circle" />);
    expect(await screen.findByRole('heading', { level: 1, name: /Pharmacology/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Invite partners' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open chat' }).getAttribute('href')).toBe(
      '/messages/c-group-pharmacology',
    );
    expect(screen.getByRole('button', { name: 'Options for Rahul Patel' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Invitations waiting' })).toBeTruthy();
  });

  it('tells an owner with members to hand the group on before leaving', async () => {
    renderWith(<GroupDetailScreen groupId="g-pharmacology-circle" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Group options' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Leave group' }));
    expect(await screen.findByText('Hand the group on first')).toBeTruthy();
  });

  it('gives a member no Edit, Invite or member options', async () => {
    renderWith(<GroupDetailScreen groupId="g-final-frca-sep-2027" />);
    await screen.findByRole('heading', { level: 1, name: /Final FRCA/ });
    expect(screen.queryByRole('button', { name: 'Invite partners' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Options for/ })).toBeNull();
    expect(screen.getByText('Chidi Okafor')).toBeTruthy();
  });

  it('shows a visitor the summary and owner with Join, and no member list', async () => {
    renderWith(<GroupDetailScreen groupId="g-physics-club" />);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByRole('button', { name: 'Join group' })).toBeTruthy();
    expect(screen.getByText(/Run by/)).toBeTruthy();
    expect(screen.getByText('Join to see who’s in it and to read the chat.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Open chat' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Members' })).toBeNull();
  });

  it('offers Accept and Decline to someone invited', async () => {
    renderWith(<GroupDetailScreen groupId="g-icm-viva" />);
    expect(await screen.findByRole('button', { name: 'Accept invitation' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Decline' })).toBeTruthy();
    expect(screen.getByText('Ben Turner invited you to this group.')).toBeTruthy();
  });

  it('explains a refused join in friendly words', async () => {
    api = {
      ...createMockGroupsApi({ latencyMs: 0 }),
      join: () =>
        Promise.reject(
          new ApiError({
            status: 409,
            code: GROUPS_ERROR_CODES.membershipLimit,
            message: 'No',
            meta: { limit: 50 },
          }),
        ),
    };
    renderWith(<GroupDetailScreen groupId="g-physics-club" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Join group' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalled());
    expect(notifyError.mock.calls[0]?.[0]).toMatchObject({
      description: 'You’re in 50 groups, the most you can join. Leave one to join another.',
    });
  });

  it('marks a suspended group read-only', async () => {
    renderWith(<GroupDetailScreen groupId="g-night-shift" />);
    expect(await screen.findByText('This group is suspended.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Invite partners' })).toBeNull();
  });

  it('is Page not found when the group isn’t there', async () => {
    renderWith(<GroupDetailScreen groupId="g-nowhere" />);
    expect(await screen.findByText('Page not found')).toBeTruthy();
  });
});

describe('Report group on a group’s page', () => {
  const openReport = async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Group options' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Report group' }));
    return screen.findByRole('dialog', { name: 'Report this group' });
  };

  it('asks why, needs details for Something else, and thanks the member', async () => {
    const report = vi.fn(() => Promise.resolve());
    api = { ...createMockGroupsApi({ latencyMs: 0 }), report };
    renderWith(<GroupDetailScreen groupId="g-final-frca-sep-2027" />);
    const dialog = await openReport();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    expect(await within(dialog).findByText('Choose what’s wrong with it.')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Something else' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    expect(await within(dialog).findByText('Tell us what’s wrong with this group.')).toBeTruthy();
    expect(within(dialog).getByText('0/500')).toBeTruthy();
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Tell us what’s wrong' }), {
      target: { value: 'Selling exam answers' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    await waitFor(() =>
      expect(report).toHaveBeenCalledWith('g-final-frca-sep-2027', {
        reason: 'other',
        details: 'Selling exam answers',
        alsoLeave: false,
      }),
    );
    await waitFor(() => expect(notifySuccess).toHaveBeenCalled());
    expect(notifySuccess.mock.calls.at(-1)?.[0]).toMatchObject({
      title: 'Report sent',
      description: 'Thanks. Our team will review Final FRCA, Sep 2027.',
    });
    expect(push).not.toHaveBeenCalled();
  });

  it('can leave the group in the same step', async () => {
    renderWith(<GroupDetailScreen groupId="g-final-frca-sep-2027" />);
    const dialog = await openReport();
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Harassment or bullying' }));
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Also leave this group' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/groups'));
    expect(notifySuccess.mock.calls.at(-1)?.[0]).toMatchObject({
      description:
        'Thanks. Our team will review Final FRCA, Sep 2027. You left the group and its chat.',
    });
  });

  it('says so kindly when the group was already reported', async () => {
    renderWith(<GroupDetailScreen groupId="g-final-frca-sep-2027" />);
    await api.report('g-final-frca-sep-2027', { reason: 'spam' });
    const dialog = await openReport();
    fireEvent.click(within(dialog).getByRole('radio', { name: /Spam/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    await waitFor(() => expect(notifyInfo).toHaveBeenCalled());
    expect(notifyInfo.mock.calls[0]?.[0]).toMatchObject({
      title: 'Already reported',
      description: 'You’ve already reported Final FRCA, Sep 2027. Our team is looking into it.',
    });
    expect(notifyError).not.toHaveBeenCalled();
  });

  it('lets a visitor to an open group report it, without Also leave', async () => {
    renderWith(<GroupDetailScreen groupId="g-physics-club" />);
    const dialog = await openReport();
    expect(within(dialog).queryByRole('checkbox', { name: 'Also leave this group' })).toBeNull();
  });

  it('isn’t offered to the owner', async () => {
    renderWith(<GroupDetailScreen groupId="g-pharmacology-circle" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Group options' }));
    await screen.findByRole('menuitem', { name: 'Leave group' });
    expect(screen.queryByRole('menuitem', { name: 'Report group' })).toBeNull();
  });

  it('asks before leaving', async () => {
    renderWith(<GroupDetailScreen groupId="g-final-frca-sep-2027" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Group options' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Leave group' }));
    expect(
      await screen.findByRole('alertdialog', { name: 'Leave Final FRCA, Sep 2027?' }),
    ).toBeTruthy();
  });
});
