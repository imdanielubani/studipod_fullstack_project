import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as AdministratorsApiModule from '@/features/administrator-management/api';
import type { AdministratorsApi } from '@/features/administrator-management/api/contract';
import { createMockAdministratorsApi } from '@tests/fixtures/administrator-management/mock-administrators-api';
import {
  MOCK_TEAM_CODE,
  MockTeamStore,
} from '@tests/fixtures/administrator-management/mock-team-store';
import { signInWith } from '@tests/support/examination-management/test-utils';

import type * as RolesApiModule from '../api';
import type { RolesApi } from '../api/contract';
import { createMockRolesApi } from '@tests/fixtures/role-management/mock-roles-api';
import { checkRole, NewRolePage, RoleEditorPage } from './role-editor-page';
import { RolesPage } from './roles-page';

const push = vi.fn();
const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace, back: vi.fn() }),
  usePathname: () => '/roles-permissions',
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

let roles: RolesApi;
let admins: AdministratorsApi;
vi.mock('../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof RolesApiModule>()),
  loadRolesApi: () => Promise.resolve(roles),
}));
vi.mock('@/features/administrator-management/api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof AdministratorsApiModule>()),
  loadAdministratorsApi: () => Promise.resolve(admins),
}));

function renderPage(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

async function enterCode(confirmLabel: string) {
  const dialog = await screen.findByRole('dialog', { name: 'Enter the code we emailed you' });
  fireEvent.paste(within(dialog).getByLabelText('Digit 1 of 6'), {
    clipboardData: { getData: () => MOCK_TEAM_CODE },
  });
  fireEvent.click(within(dialog).getByRole('button', { name: confirmLabel }));
}

beforeEach(() => {
  const store = new MockTeamStore();
  roles = createMockRolesApi({ latencyMs: 0, store });
  admins = createMockAdministratorsApi({ latencyMs: 0, store });
  push.mockReset();
  replace.mockReset();
  notifySuccess.mockReset();
  signInWith(['admins.view', 'admins.manage']);
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});

describe('RolesPage', () => {
  it('lists the built-in role first with members and permissions', async () => {
    renderPage(<RolesPage />);
    const table = await screen.findByRole('table', { name: 'Roles' });
    const links = within(table).getAllByRole('link');
    expect(links[0]).toHaveTextContent('Super Admin');
    expect(links[0]).toHaveAttribute('href', '/roles-permissions/role-super-admin');
    expect(within(table).getAllByText('Built in').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'New role' }).length).toBeGreaterThan(0);
  });

  it('hides New role without admins.manage', async () => {
    signInWith(['admins.view']);
    renderPage(<RolesPage />);
    await screen.findByRole('table', { name: 'Roles' });
    expect(screen.queryAllByRole('link', { name: 'New role' })).toHaveLength(0);
  });
});

describe('RoleEditorPage', () => {
  it('keeps a built-in role read only', async () => {
    renderPage(<RoleEditorPage id="role-super-admin" />);
    expect((await screen.findAllByText(/Built-in roles can’t be changed/)).length).toBeGreaterThan(
      0,
    );
    expect(await screen.findByRole('checkbox', { name: 'All Users permissions' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });

  it('selects a whole module and saves after a reason and the code', async () => {
    renderPage(<RoleEditorPage id="role-content-editor" />);
    const exams = await screen.findByRole('checkbox', { name: 'All Examinations permissions' });
    expect(exams).not.toBeChecked();
    expect((exams as HTMLInputElement).indeterminate).toBe(true);
    fireEvent.click(exams);
    expect(exams).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Import examination data' })).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save Content Editor?' });
    expect(within(dialog).getByText('1 permission added')).toBeVisible();
    fireEvent.change(within(dialog).getByLabelText('Reason (required)'), {
      target: { value: 'Imports too' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await enterCode('Save role');
    await waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Content Editor was saved' }),
      ),
    );
    expect((await roles.getRole('role-content-editor')).permissions).toContain('exams.import');
  });

  it('lists the members of a role', async () => {
    renderPage(<RoleEditorPage id="role-moderator" />);
    expect(await screen.findByRole('link', { name: 'Tunde Bakare' })).toHaveAttribute(
      'href',
      '/administrators/adm-tunde',
    );
  });

  it('asks where members go before deleting a role in use', async () => {
    renderPage(<RoleEditorPage id="role-moderator" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete role' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete Moderator?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(await within(dialog).findByText('Choose a role to move them to.')).toBeVisible();

    fireEvent.click(within(dialog).getByRole('button', { name: /^Move 2 people to/ }));
    const list = await within(dialog).findByRole('listbox', { name: 'Move 2 people to' });
    const feed = await within(list).findByRole('option', { name: 'Feed Moderator' });
    // The role being deleted is not offered.
    expect(within(list).queryByRole('option', { name: 'Moderator' })).toBeNull();
    fireEvent.click(feed);
    fireEvent.change(within(dialog).getByLabelText('Reason (required)'), {
      target: { value: 'Merged into Feed Moderator' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await enterCode('Delete role');
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/roles-permissions'));
    expect((await admins.getAdministrator('adm-tunde')).roles[0]?.name).toBe('Feed Moderator');
  });
});

describe('NewRolePage', () => {
  it('checks the form, then creates the role and opens it', async () => {
    renderPage(<NewRolePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Create role' }));
    expect(await screen.findByText('Choose at least one permission.')).toBeVisible();
    fireEvent.change(screen.getByLabelText('Role name'), { target: { value: 'Support Lead' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'All Support permissions' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create role' }));
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith(expect.stringMatching(/^\/roles-permissions\/role-/)),
    );
  });

  it('is not offered without admins.manage', async () => {
    signInWith(['admins.view']);
    renderPage(<NewRolePage />);
    expect(screen.queryByRole('button', { name: 'Create role' })).not.toBeInTheDocument();
  });
});

describe('checkRole', () => {
  it('needs a name of 2 to 60 characters and one permission', () => {
    expect(checkRole({ name: 'A', description: '', permissions: [] })).toEqual({
      name: expect.any(String),
      permissions: expect.any(String),
    });
    expect(checkRole({ name: 'x'.repeat(61), description: '', permissions: ['a'] }).name).toBe(
      'Use 60 characters or fewer.',
    );
    expect(checkRole({ name: 'Lead', description: '', permissions: ['a'] })).toEqual({});
  });
});
