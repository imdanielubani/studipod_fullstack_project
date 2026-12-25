import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { signInWith } from '@tests/support/examination-management/test-utils';
import { ApiError } from '@/services/http/api-error';

import type * as GroupsApiModule from '../api';
import type { GroupsApi } from '../api/contract';
import { createMockGroupsApi } from '@tests/fixtures/group-management/mock-groups-api';
import { GroupDetailPage } from './detail/group-detail-page';
import { GroupsPage } from './list/groups-page';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/groups',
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

let api: GroupsApi;
vi.mock('../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof GroupsApiModule>()),
  loadGroupsApi: () => Promise.resolve(api),
}));

function renderPage(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

async function idOf(name: string) {
  const page = await api.listGroups({
    status: 'all',
    search: name,
    examId: null,
    visibility: null,
    page: 1,
  });
  return page.items.find((g) => g.name === name)!.id;
}

beforeEach(() => {
  api = createMockGroupsApi({ latencyMs: 0 });
  push.mockReset();
  notifySuccess.mockReset();
  signInWith(['groups.view', 'groups.manage']);
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});

describe('GroupsPage', () => {
  it('lists the groups with status counts, owners and open reports', async () => {
    renderPage(<GroupsPage />);
    const table = await screen.findByRole('table', { name: 'Study groups' });
    expect(within(table).getByRole('link', { name: 'PLAB 1 Lagos circle' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/groups\//),
    );
    expect(screen.getByRole('tab', { name: 'All · 8' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Suspended · 1' })).toBeInTheDocument();
    expect(within(table).getAllByText('1 open').length).toBeGreaterThan(0);
    expect(screen.getByText('Showing 8 of 8 groups')).toBeInTheDocument();
  });

  it('filters by status and explains an empty search', async () => {
    renderPage(<GroupsPage />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Deleted · 1' }));
    expect(await screen.findByText('Showing 1 of 1 group')).toBeInTheDocument();
    expect(
      within(screen.getByRole('table', { name: 'Study groups' })).getByText(
        'PLAB 1 mock exam marathon',
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'All · 8' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search groups' }), {
      target: { value: 'nobody here' },
    });
    expect(await screen.findByText('No groups match “nobody here”')).toBeInTheDocument();
  });

  it('offers Suspend or Restore by status, and only View without groups.manage', async () => {
    renderPage(<GroupsPage />);
    const table = await screen.findByRole('table', { name: 'Study groups' });
    fireEvent.click(within(table).getByRole('button', { name: 'Actions for Morning study hall' }));
    let menu = screen.getByRole('menu', { name: 'Actions for Morning study hall' });
    expect(within(menu).getByRole('menuitem', { name: 'Suspend' })).toBeInTheDocument();
    expect(within(menu).queryByRole('menuitem', { name: 'Restore' })).toBeNull();
    fireEvent.keyDown(menu, { key: 'Escape' });

    const aws = 'AWS Solutions Architect weekend sprint';
    fireEvent.click(within(table).getByRole('button', { name: `Actions for ${aws}` }));
    menu = screen.getByRole('menu', { name: `Actions for ${aws}` });
    expect(within(menu).getByRole('menuitem', { name: 'Restore' })).toBeInTheDocument();
    expect(within(menu).queryByRole('menuitem', { name: 'Suspend' })).toBeNull();
  });

  it('shows only View group to someone without groups.manage', async () => {
    signInWith(['groups.view']);
    renderPage(<GroupsPage />);
    const table = await screen.findByRole('table', { name: 'Study groups' });
    fireEvent.click(within(table).getByRole('button', { name: 'Actions for Morning study hall' }));
    const menu = screen.getByRole('menu', { name: 'Actions for Morning study hall' });
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['View group']);
  });

  it('says so when the administrator lacks groups.view', async () => {
    signInWith(['users.view']);
    renderPage(<GroupsPage />);
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText(/groups\.view/)).toBeInTheDocument();
  });
});

describe('GroupDetailPage', () => {
  it('shows the overview, members, reports linking to Moderation and the history', async () => {
    const id = await idOf('AWS Solutions Architect weekend sprint');
    renderPage(<GroupDetailPage id={id} />);
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'AWS Solutions Architect weekend sprint',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Suspended on/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'RPT-2057' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/moderation\/case_/),
    );
    expect(screen.getAllByText(/Kemi Adeyemi suspended the group/).length).toBeGreaterThan(0);
    expect(screen.getByText('Messages in the group chat stay private and aren’t shown here.'));
    expect(screen.getAllByRole('button', { name: 'Restore' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Suspend' })).toBeNull();
  });

  it('hides every action without groups.manage', async () => {
    signInWith(['groups.view']);
    const id = await idOf('Morning study hall');
    renderPage(<GroupDetailPage id={id} />);
    await screen.findByRole('heading', { level: 1, name: 'Morning study hall' });
    expect(screen.queryByRole('button', { name: 'Suspend' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Change group admin' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Actions for/ })).toBeNull();
    expect(screen.getByText('You can view this group')).toBeInTheDocument();
  });

  it('offers no actions on a deleted group', async () => {
    const id = await idOf('PLAB 1 mock exam marathon');
    renderPage(<GroupDetailPage id={id} />);
    await screen.findByRole('heading', { level: 1, name: 'PLAB 1 mock exam marathon' });
    expect(screen.queryByRole('button', { name: 'Restore' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Actions for/ })).toBeNull();
  });

  it('suspends with a required reason, then shows the new status', async () => {
    const id = await idOf('Morning study hall');
    renderPage(<GroupDetailPage id={id} />);
    await screen.findByRole('heading', { level: 1, name: 'Morning study hall' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Suspend' })[0]!);
    const dialog = screen.getByRole('dialog', { name: 'Suspend Morning study hall?' });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Suspend group' }));
    expect(await within(dialog).findByText(/Enter a reason/)).toBeInTheDocument();

    fireEvent.change(within(dialog).getByRole('textbox', { name: /Reason/ }), {
      target: { value: 'Paid exam dumps shared in the chat' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Suspend group' }));
    await waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Morning study hall is suspended' }),
      ),
    );
    expect((await screen.findAllByRole('button', { name: 'Restore' })).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Paid exam dumps shared in the chat').length).toBeGreaterThan(0);
  });

  it('explains when the group changed in the meantime', async () => {
    const id = await idOf('Morning study hall');
    const suspend = vi.spyOn(api, 'suspend').mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'admin_groups.invalid_state',
        message: 'Only an active group can be suspended.',
        requestId: 'r1',
      }),
    );
    renderPage(<GroupDetailPage id={id} />);
    await screen.findByRole('heading', { level: 1, name: 'Morning study hall' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Suspend' })[0]!);
    const dialog = screen.getByRole('dialog', { name: 'Suspend Morning study hall?' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Reason/ }), {
      target: { value: 'Spam' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Suspend group' }));
    await waitFor(() => expect(suspend).toHaveBeenCalled());
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('removes a member from the member menu', async () => {
    const id = await idOf('Final NMC CBT, March 2027');
    const group = await api.getGroup(id);
    const member = group.members.find((m) => m.role === 'member')!;
    renderPage(<GroupDetailPage id={id} />);
    await screen.findByRole('heading', { level: 1, name: group.name });
    fireEvent.click(screen.getByRole('button', { name: `Actions for ${member.fullName}` }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove from group' }));
    const dialog = screen.getByRole('dialog', { name: `Remove ${member.fullName}?` });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Reason/ }), {
      target: { value: 'Harassing members' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove member' }));
    await waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({ title: `${member.fullName} was removed` }),
      ),
    );
  });

  it('lists reports about the group and resolves an open one with a note', async () => {
    const id = await idOf('Final NMC CBT, March 2027');
    renderPage(<GroupDetailPage id={id} />);
    const section = await screen.findByRole('region', { name: 'Group reports' });
    expect(within(section).getByText('1 open · about the group itself.')).toBeInTheDocument();
    expect(within(section).getByRole('link', { name: 'Fatima Bello' })).toBeInTheDocument();
    expect(within(section).getByText(/Resolved by Kemi Adeyemi/)).toBeInTheDocument();
    const resolveButtons = within(section).getAllByRole('button', { name: /^Resolve/ });
    expect(resolveButtons).toHaveLength(1);

    fireEvent.click(resolveButtons[0]!);
    const dialog = screen.getByRole('dialog', { name: 'Resolve this report?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Resolve report' }));
    expect(await within(dialog).findByText('Enter a note before you resolve it.')).toBeVisible();

    fireEvent.change(within(dialog).getByRole('textbox', { name: /Note/ }), {
      target: { value: 'The owner rewrote the description.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Resolve report' }));
    await waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Report resolved' }),
      ),
    );
    expect(await within(section).findByText('None open · about the group itself.')).toBeVisible();
    expect(within(section).getByText(/The owner rewrote the description\./)).toBeInTheDocument();
    expect(within(section).queryByRole('button', { name: /^Resolve/ })).toBeNull();
  });

  it('explains when someone already resolved the report', async () => {
    const id = await idOf('Final NMC CBT, March 2027');
    vi.spyOn(api, 'resolveReport').mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'admin_groups.already_resolved',
        message: 'Already resolved.',
        requestId: 'r1',
      }),
    );
    renderPage(<GroupDetailPage id={id} />);
    const section = await screen.findByRole('region', { name: 'Group reports' });
    fireEvent.click(within(section).getByRole('button', { name: /^Resolve/ }));
    const dialog = screen.getByRole('dialog', { name: 'Resolve this report?' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Note/ }), {
      target: { value: 'Checked' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Resolve report' }));
    expect(await within(dialog).findByText(/Someone already resolved this report/)).toBeVisible();
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('shows group reports without Resolve to someone without groups.manage', async () => {
    signInWith(['groups.view']);
    const id = await idOf('Final NMC CBT, March 2027');
    renderPage(<GroupDetailPage id={id} />);
    const section = await screen.findByRole('region', { name: 'Group reports' });
    expect(within(section).getAllByText(/Harassment|Spam/).length).toBe(2);
    expect(within(section).queryByRole('button', { name: /^Resolve/ })).toBeNull();
  });

  it('says when no one has reported the group', async () => {
    const id = await idOf('Morning study hall');
    renderPage(<GroupDetailPage id={id} />);
    const section = await screen.findByRole('region', { name: 'Group reports' });
    expect(within(section).getByText('No one has reported this group.')).toBeInTheDocument();
  });

  it('says when the group does not exist', async () => {
    renderPage(<GroupDetailPage id="missing" />);
    expect(await screen.findByText('We couldn’t find this group')).toBeInTheDocument();
  });
});
