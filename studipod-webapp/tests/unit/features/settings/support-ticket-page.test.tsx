import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as SupportApiModule from '@/features/settings/api';
import type { SupportTicketDetail } from '@/features/settings/api';
import { TicketPage } from '@/features/settings/components/help/tickets/ticket-page';
import { useSupportTicketsStore } from '@/features/settings/lib/support-tickets-store';
import { messages } from '@/i18n/messages';
import { ApiError } from '@/lib/api/api-error';

const notifySuccess = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: { success: (content: unknown) => notifySuccess(content), dismiss: vi.fn() },
}));

const getTicket = vi.fn();
const reply = vi.fn();
const attachReplyScreenshot = vi.fn();
const closeTicket = vi.fn();
const screenshot = vi.fn();
const listTickets = vi.fn();
const summary = vi.fn();
vi.mock('@/features/settings/api', async (importOriginal) => ({
  ...(await importOriginal<typeof SupportApiModule>()),
  loadSupportApi: () =>
    Promise.resolve({
      getTicket,
      reply,
      attachReplyScreenshot,
      closeTicket,
      screenshot,
      listTickets,
      summary,
    }),
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/help/contact/tickets/t-1042',
}));

const TICKET: SupportTicketDetail = {
  id: 't-1042',
  number: 1042,
  topic: 'video',
  subject: 'My call paused after 18 minutes',
  status: 'awaiting-candidate',
  hasScreenshot: true,
  createdAt: '2026-12-05T10:00:00.000Z',
  unread: false,
  lastActivityAt: '2026-12-06T09:30:00.000Z',
  relatedSession: 'Mock OSCE with Sarah Okafor',
  canReply: true,
  canClose: true,
  reopenUntil: null,
  thread: [
    {
      id: 't-1042',
      from: 'candidate',
      authorName: 'Daniel Ubani',
      body: 'My session paused at about 19:18.',
      hasScreenshot: true,
      createdAt: '2026-12-05T10:00:00.000Z',
    },
    {
      id: 'r-1',
      from: 'support',
      authorName: 'Grace Hopper',
      body: 'Thanks, did you see a message about minutes?',
      hasScreenshot: false,
      createdAt: '2026-12-06T09:30:00.000Z',
    },
  ],
};

const MY_REPLY = {
  id: 'r-2',
  from: 'candidate' as const,
  authorName: 'Daniel Ubani',
  body: 'No message at all.',
  hasScreenshot: false,
  createdAt: '2026-12-06T10:00:00.000Z',
};

function renderPage() {
  return render(
    <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
      <TicketPage ticketId="t-1042" />
    </NextIntlClientProvider>,
  );
}

function replyBox() {
  return screen.getByLabelText('Your reply') as HTMLTextAreaElement;
}

function write(text: string) {
  fireEvent.change(replyBox(), { target: { value: text } });
}

beforeEach(() => {
  useSupportTicketsStore.getState().reset();
  notifySuccess.mockClear();
  getTicket.mockReset().mockResolvedValue(TICKET);
  reply
    .mockReset()
    .mockResolvedValue({ ...TICKET, status: 'open', thread: [...TICKET.thread, MY_REPLY] });
  attachReplyScreenshot.mockReset();
  closeTicket.mockReset();
  screenshot.mockReset().mockResolvedValue(new Blob([new Uint8Array([1])], { type: 'image/png' }));
  listTickets.mockReset().mockResolvedValue([]);
  summary.mockReset().mockResolvedValue({ unread: 0 });
  URL.createObjectURL = vi.fn(() => 'blob:shot');
  URL.revokeObjectURL = vi.fn();
});

describe('Support ticket page', () => {
  it('shows the ticket and its conversation, oldest first', async () => {
    renderPage();
    expect(
      await screen.findByRole('heading', { name: 'My call paused after 18 minutes' }),
    ).toBeTruthy();
    expect(screen.getByText('#1042')).toBeTruthy();
    expect(screen.getByText('Video room')).toBeTruthy();
    expect(screen.getByText('Support replied')).toBeTruthy();
    expect(screen.getByText('Related session: Mock OSCE with Sarah Okafor')).toBeTruthy();

    const items = within(screen.getByRole('list', { name: 'Conversation' })).getAllByRole(
      'listitem',
    );
    expect(items.map((item) => item.getAttribute('data-from'))).toEqual(['candidate', 'support']);
    expect(items[0]!.textContent).toContain('You');
    expect(items[0]!.textContent).not.toContain('Daniel Ubani');
    expect(items[1]!.textContent).toContain('Grace Hopper');
    expect(getTicket).toHaveBeenCalledWith('t-1042');
  });

  it('refreshes My tickets and the unread count once the ticket is open', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'My call paused after 18 minutes' });
    await waitFor(() => expect(summary).toHaveBeenCalled());
    expect(listTickets).toHaveBeenCalled();
  });

  it('shows a screenshot thumbnail that opens larger and frees it on leaving', async () => {
    const { unmount } = renderPage();
    // Two requests in a row (the ticket, then its image): allow for a busy machine.
    const open = await screen.findByRole(
      'button',
      { name: 'Open the screenshot' },
      { timeout: 5000 },
    );
    expect(screenshot).toHaveBeenCalledWith('t-1042', 't-1042');
    fireEvent.click(open);
    expect(screen.getByRole('heading', { name: 'Screenshot' })).toBeTruthy();
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:shot');
  });

  it('sends a reply, counts characters and empties the box', async () => {
    renderPage();
    await screen.findByLabelText('Your reply');
    fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
    expect(screen.getByText('Write a reply first.')).toBeTruthy();
    expect(reply).not.toHaveBeenCalled();

    write('  No message at all.  ');
    expect(screen.getByText('22 / 2000')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
    await waitFor(() => expect(replyBox().value).toBe(''));
    expect(reply).toHaveBeenCalledWith('t-1042', 'No message at all.');
    expect(screen.getByText('No message at all.')).toBeTruthy();
    expect(notifySuccess.mock.calls.at(-1)?.[0]).toMatchObject({ title: 'Reply sent' });
    expect(attachReplyScreenshot).not.toHaveBeenCalled();
  });

  it('adds a screenshot to the reply just sent', async () => {
    attachReplyScreenshot.mockResolvedValue({
      ...TICKET,
      status: 'open',
      thread: [...TICKET.thread, { ...MY_REPLY, hasScreenshot: true }],
    });
    const { container } = renderPage();
    await screen.findByLabelText('Your reply');
    write('Here is what I saw.');
    const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'call.jpg', {
      type: 'image/jpeg',
    });
    fireEvent.change(
      container.querySelector('[data-testid="ticket-screenshot-input"]') as HTMLInputElement,
      { target: { files: [file] } },
    );
    expect(screen.getByText('call.jpg')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
    await waitFor(() => expect(attachReplyScreenshot).toHaveBeenCalledWith('t-1042', 'r-2', file));
    await waitFor(() => expect(screen.queryByText('call.jpg')).toBeNull());
  });

  it('refuses a screenshot that isn’t a JPG or PNG', async () => {
    const { container } = renderPage();
    await screen.findByLabelText('Your reply');
    const file = new File(['gif'], 'call.gif', { type: 'image/gif' });
    fireEvent.change(
      container.querySelector('[data-testid="ticket-screenshot-input"]') as HTMLInputElement,
      { target: { files: [file] } },
    );
    expect(screen.getByText('Choose a JPG or PNG image.')).toBeTruthy();
  });

  it('says so when the reply went but its screenshot was too late', async () => {
    attachReplyScreenshot.mockRejectedValue(
      new ApiError({ status: 409, code: 'SCREENSHOT_NOT_ALLOWED', message: 'Too late.' }),
    );
    const { container } = renderPage();
    await screen.findByLabelText('Your reply');
    write('Here is what I saw.');
    fireEvent.change(
      container.querySelector('[data-testid="ticket-screenshot-input"]') as HTMLInputElement,
      { target: { files: [new File(['x'], 'call.png', { type: 'image/png' })] } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
    expect(
      await screen.findByText(/Your reply was sent, but the screenshot couldn’t be added any more/),
    ).toBeTruthy();
  });

  it('keeps the reply and explains a rate limit', async () => {
    reply.mockRejectedValue(new ApiError({ status: 429, code: 'RATE_LIMITED', message: 'Slow.' }));
    renderPage();
    await screen.findByLabelText('Your reply');
    write('Still broken.');
    fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
    expect(await screen.findByText(/You’re sending replies quickly/)).toBeTruthy();
    expect(replyBox().value).toBe('Still broken.');
  });

  it('closes the ticket after asking first', async () => {
    closeTicket.mockResolvedValue({
      ...TICKET,
      status: 'closed',
      canClose: false,
      reopenUntil: '2026-12-13T10:00:00.000Z',
    });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Close ticket' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Close this ticket?' });
    expect(closeTicket).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close ticket' }));
    await waitFor(() => expect(closeTicket).toHaveBeenCalledWith('t-1042'));
    expect(
      await screen.findByText('This ticket is closed. Reply by 13 Dec 2026 to reopen it.'),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Close ticket' })).toBeNull();
    expect(notifySuccess.mock.calls.at(-1)?.[0]).toMatchObject({ title: 'Ticket closed' });
  });

  it('tells a resolved ticket until when a reply reopens it', async () => {
    getTicket.mockResolvedValue({
      ...TICKET,
      status: 'resolved',
      reopenUntil: '2026-12-20T09:00:00.000Z',
    });
    renderPage();
    expect(
      await screen.findByText('This ticket is resolved. Reply by 20 Dec 2026 to reopen it.'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Your reply')).toBeTruthy();
  });

  it('points to a new ticket once a ticket is locked', async () => {
    getTicket.mockResolvedValue({
      ...TICKET,
      status: 'closed',
      canReply: false,
      canClose: false,
      reopenUntil: null,
    });
    renderPage();
    expect(await screen.findByText('This ticket can’t take replies any more')).toBeTruthy();
    expect(screen.queryByLabelText('Your reply')).toBeNull();
    for (const link of screen.getAllByRole('link', { name: 'Send a new ticket' })) {
      expect(link.getAttribute('href')).toBe('/help/contact');
    }
  });

  it('locks the ticket when a reply is refused as too late', async () => {
    reply.mockRejectedValue(
      new ApiError({ status: 409, code: 'SUPPORT_TICKET_LOCKED', message: 'Locked.' }),
    );
    renderPage();
    await screen.findByLabelText('Your reply');
    write('Hello again.');
    fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
    expect(await screen.findByText(/so it can’t be reopened/)).toBeTruthy();
    expect(screen.getByText('This ticket can’t take replies any more')).toBeTruthy();
    expect(screen.queryByLabelText('Your reply')).toBeNull();
  });

  it('says when the ticket can’t be found', async () => {
    getTicket.mockRejectedValue(new ApiError({ status: 404, code: 'NOT_FOUND', message: 'No.' }));
    renderPage();
    expect(await screen.findByText('We couldn’t find this ticket')).toBeTruthy();
  });

  it('offers Try again when the ticket can’t be loaded', async () => {
    getTicket.mockRejectedValueOnce(
      new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'x' }),
    );
    renderPage();
    expect(await screen.findByText('We couldn’t open this ticket')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('heading', { name: 'My call paused after 18 minutes' }),
    ).toBeTruthy();
  });
});
