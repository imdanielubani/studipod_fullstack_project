import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { signInWith } from '@tests/support/examination-management/test-utils';
import { ApiError } from '@/services/http/api-error';

import type * as SupportApiModule from '../api';
import type { SupportApi } from '../api/contract';
import { createMockSupportApi } from '@tests/fixtures/support-management/mock-support-api';
import { TicketDetailPage } from './detail/ticket-detail-page';
import {
  polyfillDialog,
  renderPage,
  ticketIdOf,
} from '@tests/support/support-management/test-utils';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/support/t1',
}));

const notifySuccess = vi.fn();
const notifyWarning = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifySuccess(content),
    info: vi.fn(),
    warning: (content: unknown) => notifyWarning(content),
    error: vi.fn(),
    dismiss: vi.fn(),
  },
}));

let api: SupportApi;
vi.mock('../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof SupportApiModule>()),
  loadSupportApi: () => Promise.resolve(api),
}));

const ALL = ['tickets.view', 'tickets.reply', 'tickets.assign'];

async function openTicket(reference: string) {
  const id = await ticketIdOf(api, reference);
  renderPage(<TicketDetailPage id={id} />);
  await screen.findByRole('region', { name: 'Conversation' });
  return id;
}

beforeEach(() => {
  api = createMockSupportApi({ latencyMs: 0 });
  notifySuccess.mockReset();
  notifyWarning.mockReset();
  signInWith(ALL);
  polyfillDialog();
  URL.createObjectURL = vi.fn(() => 'blob:screenshot');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('TicketDetailPage', () => {
  it('shows the thread, the candidate and the details', async () => {
    await openTicket('TCK-1042');
    expect(
      screen.getByText('The video stopped after ten minutes and my partner could not hear me.'),
    ).toBeInTheDocument();
    const candidate = screen.getByRole('region', { name: 'Candidate' });
    expect(
      within(candidate).getAllByRole('link', { name: /Chiamaka Eze|Open their profile/ })[0],
    ).toHaveAttribute('href', expect.stringMatching(/^\/users\//));
    expect(within(candidate).getByText(/^usr_/)).toBeInTheDocument();
    const details = screen.getByRole('region', { name: 'Details' });
    expect(within(details).getByText('TCK-1042')).toBeInTheDocument();
    expect(within(details).getByText('Chrome on Windows')).toBeInTheDocument();
    expect(screen.getByText('This ticket is overdue')).toBeInTheDocument();
  });

  it('previews a screenshot through an object URL and enlarges it', async () => {
    await openTicket('TCK-1042');
    const open = await screen.findByRole('button', {
      name: 'Screenshot from Chiamaka Eze, open full size',
    });
    expect(within(open).getByRole('img')).toHaveAttribute('src', 'blob:screenshot');
    fireEvent.click(open);
    expect(
      await screen.findByRole('dialog', { name: 'Screenshot from Chiamaka Eze' }),
    ).toBeInTheDocument();
  });

  it('sends a reply and moves the ticket to Pending on candidate', async () => {
    await openTicket('TCK-1042');
    fireEvent.change(screen.getByLabelText('Your reply'), {
      target: { value: 'Please try again now.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
    expect(await screen.findByText('Please try again now.')).toBeInTheDocument();
    await waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(expect.objectContaining({ title: 'Reply sent' })),
    );
    expect(screen.getByLabelText('Status')).toHaveValue('awaiting-candidate');
    expect(screen.getByLabelText('Your reply')).toHaveValue('');
  });

  it('replies and resolves in one go', async () => {
    await openTicket('TCK-1043');
    fireEvent.change(screen.getByLabelText('Your reply'), {
      target: { value: 'Refund sent.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reply and resolve' }));
    await waitFor(() => expect(screen.getByLabelText('Status')).toHaveValue('resolved'));
    expect(notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Reply sent and ticket resolved' }),
    );
  });

  it('asks for a message before sending', async () => {
    await openTicket('TCK-1043');
    fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
    expect(await screen.findByText('Write your reply first.')).toBeInTheDocument();
  });

  it('adds an internal note that is marked as only for the team', async () => {
    await openTicket('TCK-1043');
    fireEvent.click(screen.getByRole('tab', { name: 'Internal note' }));
    fireEvent.change(screen.getByLabelText('Note for the team'), {
      target: { value: 'Second payment shows in Stripe.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add internal note' }));
    const note = await screen.findByRole('listitem', { name: 'Internal note from Daniel Ubani' });
    expect(within(note).getByText('Internal note, only the team sees this')).toBeInTheDocument();
    expect(within(note).getByText('Second payment shows in Stripe.')).toBeInTheDocument();
  });

  it('assigns to me, to another agent and unassigns', async () => {
    await openTicket('TCK-1042');
    const assignee = await screen.findByLabelText('Assignee');
    await waitFor(() => expect(assignee).not.toBeDisabled());
    fireEvent.click(screen.getByRole('button', { name: 'Assign to me' }));
    await waitFor(() => expect(assignee).toHaveValue('adm_1'));
    expect(notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Assigned to Daniel Ubani' }),
    );

    fireEvent.change(assignee, { target: { value: 'adm_3' } });
    await waitFor(() => expect(assignee).toHaveValue('adm_3'));
    expect(
      await screen.findByText('Daniel Ubani reassigned it from Daniel Ubani to Grace Okafor'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Unassign' }));
    await waitFor(() => expect(assignee).toHaveValue(''));
  });

  it('warns when the agent can no longer take tickets', async () => {
    const assign = vi.spyOn(api, 'assign').mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'admin_support.invalid_assignee',
        message: 'Not an agent',
        requestId: 'r1',
      }),
    );
    await openTicket('TCK-1042');
    const assignee = await screen.findByLabelText('Assignee');
    await waitFor(() => expect(assignee).not.toBeDisabled());
    fireEvent.change(assignee, { target: { value: 'adm_2' } });
    await waitFor(() =>
      expect(notifyWarning).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'They can’t take tickets' }),
      ),
    );
    expect(assign).toHaveBeenCalledWith(expect.any(String), 'adm_2');
  });

  it('changes priority and category and records them in the history', async () => {
    await openTicket('TCK-1043');
    fireEvent.change(screen.getByLabelText('Priority'), { target: { value: 'urgent' } });
    await waitFor(() => expect(screen.getByLabelText('Priority')).toHaveValue('urgent'));
    expect(
      await screen.findByText('Daniel Ubani changed the priority from High to Urgent'),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'account' } });
    expect(
      await screen.findByText('Daniel Ubani changed the category from Billing to Account'),
    ).toBeInTheDocument();
  });

  it('asks before closing a ticket', async () => {
    await openTicket('TCK-1043');
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'closed' } });
    const dialog = await screen.findByRole('alertdialog', { name: 'Close TCK-1043?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close ticket' }));
    await waitFor(() => expect(screen.getByLabelText('Status')).toHaveValue('closed'));
    expect(notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'TCK-1043 is closed' }),
    );
  });

  it('shows a missing ticket', async () => {
    renderPage(<TicketDetailPage id="nope" />);
    expect(await screen.findByText('We couldn’t find this ticket')).toBeInTheDocument();
  });
});

describe('TicketDetailPage permissions', () => {
  it('hides the composer and property controls without tickets.reply', async () => {
    signInWith(['tickets.view', 'tickets.assign']);
    await openTicket('TCK-1042');
    expect(screen.queryByLabelText('Your reply')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Send reply' })).toBeNull();
    expect(screen.queryByLabelText('Status')).toBeNull();
    expect(screen.queryAllByRole('button', { name: 'Close ticket' })).toHaveLength(0);
    expect(screen.getByText('You can view this ticket')).toBeInTheDocument();
    expect(await screen.findByLabelText('Assignee')).toBeInTheDocument();
  });

  it('hides the assign controls without tickets.assign', async () => {
    signInWith(['tickets.view', 'tickets.reply']);
    await openTicket('TCK-1042');
    expect(screen.queryByLabelText('Assignee')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Assign to me' })).toBeNull();
    expect(screen.getByLabelText('Your reply')).toBeInTheDocument();
    expect(screen.getByLabelText('Status')).toBeInTheDocument();
  });

  it('asks for tickets.view', () => {
    signInWith(['dashboard.view']);
    renderPage(<TicketDetailPage id="t1" />);
    expect(screen.getByText(/tickets\.view permission/)).toBeInTheDocument();
  });
});
