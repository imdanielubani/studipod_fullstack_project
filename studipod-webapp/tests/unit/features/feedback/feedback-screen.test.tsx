import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { loadFeedbackApi } from '@/features/feedback/api';
import { FeedbackScreen } from '@/features/feedback/components/feedback-screen';
import { seedSampleSessions } from '../../../support/fixtures/sessions';
import { sampleFeedbackLedger } from '../../../support/mocks/feedback/sample-feedback';
import { HistoryView } from '@/features/sessions/components/history/history-view';
import { SessionDetailScreen } from '@/features/sessions/components/session-detail-screen';
import { useSessionsStore } from '@/features/sessions/lib/sessions-store';
import { messages } from '@/i18n/messages';
import { kindOf, matchesFilter } from '@/features/notifications/lib/notification-kinds';
import { ApiError } from '@/lib/api/api-error';

// Feedback over the test History: the test ledger, with sessions from the Sessions store.
vi.mock('@/features/feedback/api', async (importOriginal) => {
  const { createMockFeedbackApi } =
    await import('../../../support/mocks/feedback/mock-feedback-api');
  const { findSampleSession, sampleFeedbackLedger: ledger } =
    await import('../../../support/mocks/feedback/sample-feedback');
  const api = createMockFeedbackApi({ ledger, findSession: findSampleSession, latencyMs: 0 });
  return {
    ...(await importOriginal<Record<string, unknown>>()),
    loadFeedbackApi: () => Promise.resolve(api),
  };
});

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/sessions/h1/feedback',
}));

vi.mock('@/components/ui/toast', () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() },
}));

// The sample is written for Thursday 26 November at 16:45.
const SAMPLE_NOW = new Date(2026, 10, 26, 16, 45);
const HOUR_MS = 3_600_000;

function renderWith(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const star = (count: number) =>
  screen.getByRole('radio', { name: new RegExp(`^${count} stars?,`) });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  vi.setSystemTime(SAMPLE_NOW);
  useSessionsStore.getState().reset();
  seedSampleSessions();
  sampleFeedbackLedger.reset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Rate your session', () => {
  it('shows who and what, and keeps the comment private', async () => {
    renderWith(<FeedbackScreen sessionId="h1" />);
    expect(await screen.findByText('With Rahul Patel')).toBeTruthy();
    expect(screen.getByText('Physics & clinical measurement')).toBeTruthy();
    expect(screen.getByText('Mon 23 Nov, 7:00 PM to 8:00 PM · 60 min')).toBeTruthy();
    expect(
      screen.getByText(
        'Only the StudiPod team sees this. Your partner never sees your rating or comment.',
      ),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'What went well' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'What could be better' })).toBeTruthy();
    expect(screen.getByText('Would you study with Rahul again? (optional)')).toBeTruthy();
    // Nothing takes focus on open.
    expect(document.activeElement).toBe(document.body);
  });

  it('needs a rating, then sends and updates History', async () => {
    renderWith(<FeedbackScreen sessionId="h1" />);
    await screen.findByText('With Rahul Patel');

    fireEvent.click(button('Send feedback'));
    expect(await screen.findByText('Choose a rating from 1 to 5 stars.')).toBeTruthy();
    expect(document.activeElement).toBe(star(1));

    fireEvent.click(star(4));
    expect(screen.queryByText('Choose a rating from 1 to 5 stars.')).toBeNull();
    expect(screen.getByText('Very good')).toBeTruthy();
    fireEvent.click(button('Stayed focused'));
    expect(button('Stayed focused').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: 'Yes' }));
    fireEvent.change(screen.getByLabelText('Anything else? (optional)'), {
      target: { value: 'Clear and well paced.' },
    });
    expect(screen.getByText('21 of 1000 characters')).toBeTruthy();
    fireEvent.click(button('Send feedback'));

    expect(await screen.findByRole('heading', { name: 'Thanks for your feedback' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Back to Sessions' }).getAttribute('href')).toBe(
      '/sessions?tab=history',
    );
    const row = useSessionsStore.getState().history.find((entry) => entry.id === 'h1');
    expect(row?.feedback).toMatchObject({ status: 'given', rating: 4 });
    expect(sampleFeedbackLedger.get('h1')).toMatchObject({
      rating: 4,
      tags: ['focused'],
      studyAgain: true,
      comment: 'Clear and well paced.',
    });

    fireEvent.click(button('See your feedback'));
    expect(await screen.findByText('You rated it 4 of 5: Very good')).toBeTruthy();
    expect(button('Edit feedback')).toBeTruthy();
  });

  it('allows up to five tags', async () => {
    renderWith(<FeedbackScreen sessionId="h1" />);
    await screen.findByText('With Rahul Patel');
    for (const name of [
      'Well prepared',
      'Clear explanations',
      'Good questions',
      'Encouraging',
      'Stayed focused',
    ]) {
      fireEvent.click(button(name));
    }
    expect(screen.getByText('You’ve chosen 5. Remove one to choose another.')).toBeTruthy();
    expect((button('On time') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(button('Encouraging'));
    expect((button('On time') as HTMLButtonElement).disabled).toBe(false);
  });

  it('files a report with the feedback, confidentially', async () => {
    renderWith(<FeedbackScreen sessionId="h1" />);
    await screen.findByText('With Rahul Patel');
    fireEvent.click(star(2));
    const toggle = button(/Report a problem/);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const report = screen.getByRole('group', { name: 'Report a problem' });
    expect(within(report).getByText('About Rahul Patel')).toBeTruthy();
    expect(
      within(report).getByText(
        'Reports are confidential and go straight to the StudiPod team. Rahul Patel won’t know who reported them.',
      ),
    ).toBeTruthy();

    fireEvent.click(button('Send feedback'));
    expect(await screen.findByText('Choose what the problem is.')).toBeTruthy();

    fireEvent.click(within(report).getByRole('radio', { name: 'Repeatedly didn’t turn up' }));
    fireEvent.change(within(report).getByLabelText('Details (optional)'), {
      target: { value: 'Joined 30 minutes late.' },
    });
    fireEvent.click(button('Send feedback'));

    expect(await screen.findByRole('heading', { name: 'Thanks for your feedback' })).toBeTruthy();
    expect(screen.getByText(/Your report has gone to the StudiPod team/)).toBeTruthy();
    expect(sampleFeedbackLedger.get('h1')?.reported).toBe(true);
  });

  it('shows feedback already given, read only once 24 hours have passed', async () => {
    renderWith(<FeedbackScreen sessionId="h2" />);
    expect(await screen.findByText('You rated it 4 of 5: Very good')).toBeTruthy();
    expect(screen.getByText('Clear explanations')).toBeTruthy();
    expect(screen.getByText('Feedback can’t be changed 24 hours after it’s given.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit feedback' })).toBeNull();
  });

  it('can be edited within 24 hours', async () => {
    const at = new Date(SAMPLE_NOW.getTime() - HOUR_MS).toISOString();
    sampleFeedbackLedger.set('h1', {
      rating: 3,
      tags: ['onTime'],
      comment: null,
      studyAgain: null,
      reported: true,
      createdAt: at,
      updatedAt: at,
    });
    renderWith(<FeedbackScreen sessionId="h1" />);
    expect(await screen.findByText('You can change it until Fri 27 Nov at 3:45 PM.')).toBeTruthy();
    expect(screen.getByText('You reported a problem. The StudiPod team has it.')).toBeTruthy();
    fireEvent.click(button('Edit feedback'));

    expect((star(3) as HTMLInputElement).checked).toBe(true);
    expect(button('On time').getAttribute('aria-pressed')).toBe('true');
    expect(
      screen.getByText(
        'You’ve already reported a problem with this session. The StudiPod team has it.',
      ),
    ).toBeTruthy();
    fireEvent.click(star(5));
    fireEvent.click(button('Save changes'));
    expect(await screen.findByRole('heading', { name: 'Your feedback is updated' })).toBeTruthy();
    expect(sampleFeedbackLedger.get('h1')?.rating).toBe(5);
  });

  it('explains a closed window, an unavailable session and a missing one', async () => {
    const closed = renderWith(<FeedbackScreen sessionId="h3" />);
    expect(await screen.findByRole('heading', { name: 'Feedback has closed' })).toBeTruthy();
    expect(screen.getByText(/closed on Wed 25 Nov/)).toBeTruthy();
    closed.unmount();

    const noShow = renderWith(<FeedbackScreen sessionId="h4" />);
    expect(
      await screen.findByRole('heading', { name: 'Feedback isn’t available for this session' }),
    ).toBeTruthy();
    noShow.unmount();

    renderWith(<FeedbackScreen sessionId="nope" />);
    expect(
      await screen.findByRole('heading', { name: 'We couldn’t find that session' }),
    ).toBeTruthy();
  });

  it('shows an error with Try again', async () => {
    const api = await loadFeedbackApi();
    vi.spyOn(api, 'get').mockRejectedValueOnce(
      new ApiError({ status: 409, code: 'something.else', message: 'No', requestId: 'REQ-1' }),
    );
    renderWith(<FeedbackScreen sessionId="h1" />);
    expect(
      await screen.findByRole('heading', { name: 'We couldn’t load this feedback' }),
    ).toBeTruthy();
    expect(screen.getByText('Reference REQ-1')).toBeTruthy();
    fireEvent.click(button('Try again'));
    expect(await screen.findByText('With Rahul Patel')).toBeTruthy();
  });

  it('puts the API’s validation errors under the fields', async () => {
    const api = await loadFeedbackApi();
    vi.spyOn(api, 'give').mockRejectedValueOnce(
      new ApiError({
        status: 400,
        code: 'VALIDATION_FAILED',
        message: 'Validation failed.',
        fieldErrors: [{ field: 'comment', issue: 'too long' }],
      }),
    );
    globalThis.__touchScreen = true;
    renderWith(<FeedbackScreen sessionId="h1" />);
    await screen.findByText('With Rahul Patel');
    fireEvent.click(star(4));
    fireEvent.click(button('Send feedback'));
    expect(await screen.findByText('Keep your comment to 1000 characters.')).toBeTruthy();
    expect(screen.getByText('Some answers need another look.')).toBeTruthy();
    // On a touch screen the comment field doesn't take focus (no keyboard pops up).
    expect(document.activeElement?.tagName).not.toBe('TEXTAREA');
  });

  it('says when it was already given elsewhere', async () => {
    renderWith(<FeedbackScreen sessionId="h1" />);
    await screen.findByText('With Rahul Patel');
    const at = new Date().toISOString();
    sampleFeedbackLedger.set('h1', {
      rating: 2,
      tags: [],
      comment: null,
      studyAgain: null,
      reported: false,
      createdAt: at,
      updatedAt: at,
    });
    fireEvent.click(star(4));
    fireEvent.click(button('Send feedback'));
    expect(await screen.findByText('You’ve already given feedback on this session.')).toBeTruthy();
    // The page loads again and shows what was given.
    expect(await screen.findByText('You rated it 2 of 5: Fair')).toBeTruthy();
  });
});

describe('Sessions history and detail', () => {
  it('offers Rate while feedback is open and shows the rating once given', async () => {
    renderWith(<HistoryView />);
    const rate = screen.getAllByRole('link', {
      name: 'Rate your session: Physics & clinical measurement, Mon 23 Nov',
    });
    expect(rate.length).toBeGreaterThan(0);
    expect(rate[0]?.getAttribute('href')).toBe('/sessions/h1/feedback');
    expect(screen.getAllByText('Closes Mon 30 Nov').length).toBeGreaterThan(0);
    expect(screen.getAllByText('You rated 4 of 5').length).toBeGreaterThan(0);
  });

  it('offers Rate on a completed session’s page', () => {
    renderWith(<SessionDetailScreen sessionId="h1" />);
    expect(screen.getByRole('heading', { name: 'How did it go?' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Rate session' }).getAttribute('href')).toBe(
      '/sessions/h1/feedback',
    );
  });

  it('files the "Rate your session" notification under Sessions', () => {
    const kind = kindOf('session.feedback');
    expect(kind.category).toBe('sessions');
    const item = {
      id: 'n1',
      type: 'session.feedback',
      title: 'Rate your session',
      body: 'How was your session with Rahul Patel?',
      href: '/sessions/h1/feedback',
      isUnread: true,
      createdAt: SAMPLE_NOW.toISOString(),
      actor: null,
    };
    expect(matchesFilter(item, 'sessions')).toBe(true);
    expect(matchesFilter(item, 'requests')).toBe(false);
  });
});
