import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createMockHelpApi } from '../../../support/mocks/help/mock-help-api';
import { ContactSupport } from '@/features/settings/components/help/contact-support';
import {
  HelpArticleView,
  HelpHome,
  HelpTopicView,
} from '@/features/settings/components/help/help-views';
import { useSettingsStore } from '@/features/settings/lib/settings-store';
import { useSupportTicketsStore } from '@/features/settings/lib/support-tickets-store';
import { messages } from '@/i18n/messages';
import { ApiError } from '@/lib/api/api-error';

const notifySuccess = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: { success: (content: unknown) => notifySuccess(content), dismiss: vi.fn() },
}));

const createTicket = vi.fn();
const attachScreenshot = vi.fn();
const contactDetails = vi.fn();
const listTickets = vi.fn();
const summary = vi.fn();
vi.mock('@/features/settings/api', () => ({
  loadSupportApi: () =>
    Promise.resolve({ contactDetails, createTicket, attachScreenshot, listTickets, summary }),
}));

const TICKET = {
  id: '01937a1e-0000-7000-8000-000000001042',
  number: 1042,
  topic: 'video',
  subject: 'My call paused after 18 minutes',
  status: 'open',
  hasScreenshot: false,
  createdAt: '2026-12-05T10:00:00.000Z',
  unread: false,
  lastActivityAt: '2026-12-05T10:00:00.000Z',
};

// Sample mode: the fixed articles the webapp shipped with.
vi.mock('@/features/help/api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  loadHelpApi: () => Promise.resolve(createMockHelpApi({ latencyMs: 0 })),
}));

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/help',
}));

function renderWithIntl(ui: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  useSettingsStore.getState().reset();
  // What Settings loads from the account.
  useSettingsStore.setState({
    personal: {
      ...useSettingsStore.getState().personal,
      firstName: 'Daniel',
      lastName: 'Ubani',
      email: 'daniel.ubani@nhs.net',
    },
  });
  useSupportTicketsStore.getState().reset();
  listTickets.mockReset().mockResolvedValue([]);
  summary.mockReset().mockResolvedValue({ unread: 0 });
  notifySuccess.mockClear();
  push.mockClear();
  createTicket.mockReset().mockResolvedValue(TICKET);
  attachScreenshot.mockReset().mockResolvedValue({ ...TICKET, hasScreenshot: true });
  contactDetails.mockReset().mockResolvedValue({
    supportEmail: 'support@studipod.com',
    phoneLabel: 'Contact Center',
    phone: '02013303366',
  });
});

describe('Help centre', () => {
  it('greets the candidate and lists topics with their articles', async () => {
    renderWithIntl(<HelpHome query="" />);
    expect(screen.getByText('How can we help, Daniel?')).toBeTruthy();
    expect(
      (await screen.findAllByRole('link', { name: 'Why did my video session pause?' })).length,
    ).toBeGreaterThan(0);
    expect(
      screen
        .getAllByRole('link', { name: /Start tour|Take the tour again/ })[0]!
        .getAttribute('href'),
    ).toBe('/home?tour=again');
    expect(screen.getByRole('link', { name: 'Contact support' }).getAttribute('href')).toBe(
      '/help/contact',
    );
  });

  it('searches from the field', () => {
    renderWithIntl(<HelpHome query="" />);
    const field = screen.getByRole('searchbox', { name: 'Search help' });
    fireEvent.change(field, { target: { value: 'video minutes' } });
    fireEvent.submit(field.closest('form')!);
    expect(push).toHaveBeenCalledWith('/help?q=video%20minutes');
  });

  it('shows results, or a message when nothing matches', async () => {
    const { unmount } = renderWithIntl(<HelpHome query="video minutes" />);
    expect(await screen.findByText('3 results')).toBeTruthy();
    expect(screen.getByText('Plans & billing · See how many minutes you have left…')).toBeTruthy();
    unmount();
    renderWithIntl(<HelpHome query="zebra" />);
    expect(await screen.findByText('No results for “zebra”')).toBeTruthy();
  });
});

describe('Support replies', () => {
  it('counts unread replies on Contact support', async () => {
    summary.mockResolvedValue({ unread: 2 });
    renderWithIntl(<HelpHome query="" />);
    const link = await screen.findByRole('link', { name: 'Contact support, 2 new replies' });
    expect(link.getAttribute('href')).toBe('/help/contact');
  });

  it('lists My tickets with a dot on unread replies, each opening its ticket', async () => {
    listTickets.mockResolvedValue([
      {
        ...TICKET,
        id: 'ticket-old',
        number: 1041,
        subject: 'Refund for Plus',
        status: 'resolved',
        lastActivityAt: '2026-12-04T10:00:00.000Z',
      },
      {
        ...TICKET,
        status: 'awaiting-candidate',
        unread: true,
        lastActivityAt: '2026-12-06T09:30:00.000Z',
      },
    ]);
    renderWithIntl(<ContactSupport />);
    const unread = await screen.findByRole('link', {
      name: 'Ticket #1042: My call paused after 18 minutes, New reply',
    });
    expect(unread.getAttribute('href')).toBe(`/help/contact/tickets/${TICKET.id}`);
    expect(unread.querySelector('.bg-action-primary')).toBeTruthy();
    const read = screen.getByRole('link', { name: 'Ticket #1041: Refund for Plus' });
    expect(read.getAttribute('href')).toBe('/help/contact/tickets/ticket-old');
    expect(read.querySelector('.bg-action-primary')).toBeNull();
    // Most recent activity first, with its status.
    const rows = screen.getAllByRole('link', { name: /^Ticket #/ });
    expect(rows[0]).toBe(unread);
    expect(unread.textContent).toContain('Support replied');
    expect(read.textContent).toContain('Resolved');
  });

  it('says so when there are no tickets yet', async () => {
    renderWithIntl(<ContactSupport />);
    expect(await screen.findByText(/You haven’t sent a ticket yet/)).toBeTruthy();
  });
});

describe('Topics and articles', () => {
  it('lists every article in a topic', async () => {
    renderWithIntl(<HelpTopicView topicKey="billing" />);
    expect(await screen.findByRole('link', { name: /Check your video minutes/ })).toBeTruthy();
  });

  it('shows an article, its related articles and takes feedback', async () => {
    renderWithIntl(<HelpArticleView slug="video-pause" />);
    expect(
      await screen.findByRole('heading', { name: 'Why did my video session pause?' }),
    ).toBeTruthy();
    expect(screen.getByText('Updated 1 Nov 2026 · 2 min read')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Free vs Plus' }).getAttribute('href')).toBe(
      '/help/articles/free-vs-plus',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(await screen.findByText('Thanks for letting us know.')).toBeTruthy();
  });
});

describe('Contact support', () => {
  const fill = () => {
    fireEvent.change(screen.getByLabelText('Subject'), {
      target: { value: 'My call paused after 18 minutes' },
    });
    fireEvent.change(screen.getByLabelText('Message'), {
      target: { value: 'My session with Sarah paused at about 19:18.' },
    });
  };

  it('shows the Contact Center number and support email from the email settings', async () => {
    renderWithIntl(<ContactSupport />);
    expect(await screen.findByText('Prefer to talk to us?')).toBeTruthy();
    expect(screen.getByRole('link', { name: '02013303366' }).getAttribute('href')).toBe(
      'tel:02013303366',
    );
    expect(screen.getByRole('link', { name: 'support@studipod.com' }).getAttribute('href')).toBe(
      'mailto:support@studipod.com',
    );
  });

  it('leaves the other ways out when they can’t be loaded or are hidden', async () => {
    contactDetails.mockRejectedValue(new Error('offline'));
    const { unmount } = renderWithIntl(<ContactSupport />);
    await waitFor(() => expect(contactDetails).toHaveBeenCalled());
    expect(screen.queryByText('Prefer to talk to us?')).toBeNull();
    unmount();

    contactDetails.mockReset().mockResolvedValue({ supportEmail: '', phoneLabel: '', phone: '' });
    renderWithIntl(<ContactSupport />);
    await waitFor(() => expect(contactDetails).toHaveBeenCalled());
    expect(screen.queryByText('Prefer to talk to us?')).toBeNull();
  });

  it('asks for a subject and message', () => {
    renderWithIntl(<ContactSupport />);
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(screen.getByText('Add a subject.')).toBeTruthy();
    expect(screen.getByText('Tell us what happened.')).toBeTruthy();
  });

  it('sends, shows the ticket and returns to Help', async () => {
    renderWithIntl(<ContactSupport />);
    fill();
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/help'));
    expect(notifySuccess.mock.calls.at(-1)?.[0]).toMatchObject({
      title: 'Message sent · ticket #1042',
      description: 'We’ll reply to daniel.ubani@nhs.net within 3 working days.',
    });
    expect(createTicket).toHaveBeenCalledWith({
      topic: 'video',
      subject: 'My call paused after 18 minutes',
      message: 'My session with Sarah paused at about 19:18.',
      relatedSession: undefined,
      includeDeviceDetails: true,
    });
    expect(attachScreenshot).not.toHaveBeenCalled();
  });

  it('still counts as sent when the screenshot can’t be attached', async () => {
    attachScreenshot.mockRejectedValue(new Error('offline'));
    const { container } = renderWithIntl(<ContactSupport />);
    fill();
    const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'call.jpg', { type: 'image/jpeg' });
    fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: [file] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/help'));
    expect(attachScreenshot).toHaveBeenCalledWith(TICKET.id, file);
    expect(String(notifySuccess.mock.calls.at(-1)?.[0]?.description)).toContain(
      'Your screenshot couldn’t be attached',
    );
  });

  it('shows the request reference when sending fails', async () => {
    createTicket.mockRejectedValue(
      new ApiError({ status: 500, code: 'INTERNAL', message: 'boom', requestId: 'req_7f2a' }),
    );
    renderWithIntl(<ContactSupport />);
    fill();
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(await screen.findByText(/Error reference: req_7f2a./)).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });

  it('keeps the message when sending fails', async () => {
    createTicket.mockRejectedValue(new Error('offline'));
    renderWithIntl(<ContactSupport />);
    fill();
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(await screen.findByText('We couldn’t send your message')).toBeTruthy();
    expect((screen.getByLabelText('Subject') as HTMLInputElement).value).toBe(
      'My call paused after 18 minutes',
    );
    expect(push).not.toHaveBeenCalled();
  });
});
