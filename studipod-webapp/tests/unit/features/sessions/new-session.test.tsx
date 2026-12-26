import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_BOOKING_RULES } from '@/features/sessions/api/contract';
import { NewSessionFlow } from '@/features/sessions/components/new-session/new-session-flow';
import {
  addMinutes,
  findClash,
  initialDraft,
  parseCustomMinutes,
  startingMinutes,
} from '@/features/sessions/components/new-session/new-session-data';
import { PartnerPicker } from '@/features/sessions/components/new-session/partner-picker';
import { whoWhenProblems } from '@/features/sessions/components/new-session/who-when-step';
import { maxInviteesFor } from '@/features/sessions/lib/session-model';
import {
  MY_FINAL_FRCA,
  PEOPLE,
  seedSampleSessions,
  UPCOMING_SESSIONS,
} from '../../../support/fixtures/sessions';
import { myExamsOptions } from '@/features/examinations/hooks/use-exams';
import { useSessionsStore } from '@/features/sessions/lib/sessions-store';
import { messages } from '@/i18n/messages';

const notifySuccess = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifySuccess(content),
    error: vi.fn(),
    dismiss: vi.fn(),
  },
}));

// New sessions are sent to the Sessions API; the tests see what was sent.
const create = vi.hoisted(() => vi.fn());
vi.mock('@/features/sessions/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadSessionsApi: () => Promise.resolve({ create }),
}));

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/sessions/new',
}));

function renderFlow(inviteeId: string | null = null) {
  // Never fetches: My exams is already known, and the Sessions store is seeded.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
  client.setQueryData(myExamsOptions().queryKey, [MY_FINAL_FRCA]);
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        <NewSessionFlow inviteeId={inviteeId} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

function chooseOption(fieldName: RegExp, option: string) {
  fireEvent.click(screen.getByRole('button', { name: fieldName }));
  fireEvent.click(screen.getByRole('option', { name: option }));
}

const next = () => fireEvent.click(screen.getByRole('button', { name: /^Next/ }));

function completeDetails() {
  chooseOption(/^Subject/, 'Physics & clinical measurement');
  next();
}

const SAMPLE_NOW = new Date(2026, 10, 26, 16, 45);

beforeEach(() => {
  // The sample is written for Thursday 26 November at 16:45; Sessions follows the device clock.
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  vi.setSystemTime(SAMPLE_NOW);
  useSessionsStore.getState().reset();
  seedSampleSessions();
  useSessionsStore.getState().setPartners(Object.keys(PEOPLE));
  create.mockReset();
  create.mockResolvedValue({ id: 'new-session', kind: 'booked' });
  useSessionsStore.getState().setExams([{ id: MY_FINAL_FRCA.id, name: MY_FINAL_FRCA.name }]);
  notifySuccess.mockClear();
  push.mockClear();
  globalThis.__mediaMatches = true;
});

afterEach(() => {
  vi.useRealTimers();
  globalThis.__mediaMatches = undefined;
});

describe('new session helpers', () => {
  it('accepts whole minutes from 5 to 180 only', () => {
    expect(parseCustomMinutes('75')).toBe(75);
    expect(parseCustomMinutes('5')).toBe(5);
    expect(parseCustomMinutes('180')).toBe(180);
    expect(parseCustomMinutes('4')).toBeNull();
    expect(parseCustomMinutes('200')).toBeNull();
    expect(parseCustomMinutes('')).toBeNull();
  });

  it('starts at the usual session length from Settings when the rules allow it', () => {
    expect(startingMinutes(45)).toBe(45);
    expect(startingMinutes(75)).toBe(75);
    expect(startingMinutes(null)).toBe(60);
    expect(startingMinutes(200)).toBe(60);
    expect(initialDraft(null, undefined, 'scheduled', 90).minutes).toBe(90);
    useSessionsStore.setState({
      rules: { ...DEFAULT_BOOKING_RULES, customLength: { enabled: false, min: 5, max: 180 } },
    });
    expect(startingMinutes(75)).toBe(60);
    expect(startingMinutes(30)).toBe(30);
  });

  it('adds minutes to a clock time', () => {
    expect(addMinutes('19:00', 75)).toBe('20:15');
    expect(addMinutes('19:00', -10)).toBe('18:50');
  });

  it('finds a clash on the same date and start', () => {
    expect(
      findClash(UPCOMING_SESSIONS, { date: 'Tue 1 Dec', start: '19:00', end: '20:00' })?.id,
    ).toBe('exam-practice');
    expect(findClash(UPCOMING_SESSIONS, { date: 'Tue 1 Dec', start: '20:00', end: '21:00' })).toBe(
      null,
    );
  });
});

describe('New session: Details', () => {
  it('asks for a subject before going on', () => {
    renderFlow();
    next();
    expect(screen.getByText('Choose a subject for this session.')).toBeTruthy();
    expect(screen.getByText(/Step 1 of 3/)).toBeTruthy();

    completeDetails();
    expect(screen.getByText(/Step 2 of 3/)).toBeTruthy();
  });

  it('fills in the summary as choices are made', () => {
    renderFlow();
    const summary = screen.getByRole('complementary', { name: 'Your session' });
    expect(within(summary).getAllByText('Not chosen yet').length).toBeGreaterThan(0);
    chooseOption(/^Subject/, 'Pharmacology');
    expect(within(summary).getByText('Pharmacology')).toBeTruthy();
    expect(within(summary).getByText('60 minutes')).toBeTruthy();
  });

  it('saves a custom length in range and rejects one out of range', () => {
    renderFlow();
    fireEvent.click(screen.getByRole('radio', { name: 'Custom' }));
    const dialog = screen.getByRole('dialog', { name: 'Custom session length' });
    const field = within(dialog).getByRole('textbox');

    fireEvent.change(field, { target: { value: '200' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(within(dialog).getByText('Choose between 5 and 180 minutes.')).toBeTruthy();

    fireEvent.change(field, { target: { value: '75' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Custom: 75 minutes')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Change custom session length/ })).toBeTruthy();
  });

  it('Cancel returns to Sessions', () => {
    renderFlow();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(push).toHaveBeenCalledWith('/sessions');
  });
});

describe('New session: Who & when', () => {
  it('needs someone to invite', () => {
    renderFlow();
    completeDetails();
    next();
    expect(screen.getByText('Choose who you’re inviting.')).toBeTruthy();
  });

  it('adds a partner from the picker and notes when you are not connected', () => {
    renderFlow();
    completeDetails();
    const box = screen.getByRole('combobox', { name: 'Who are you inviting?' });
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: 'Ifeoma' } });
    fireEvent.click(screen.getByRole('option', { name: /Ifeoma Nwosu/ }));
    expect(screen.getByRole('button', { name: 'Remove Ifeoma Nwosu' })).toBeTruthy();
    expect(
      screen.getByText(
        'You’re not connected with Ifeoma yet. This invitation also sends a connection request.',
      ),
    ).toBeTruthy();
  });

  it('blocks Next when the chosen time clashes', () => {
    renderFlow('chidi');
    completeDetails();
    chooseOption(/^Date/, 'Tue 1 Dec 2026');
    chooseOption(/^Start/, '7:00 PM');
    expect(screen.getByRole('alert').textContent).toContain(
      'This clashes with Exam practice with Chidi Okafor',
    );
    const nextButton = screen.getByRole('button', { name: 'Next' }) as HTMLButtonElement;
    expect(nextButton.disabled).toBe(true);
    expect(screen.getByText('Tue 1 Dec · 7:00 PM · clashes')).toBeTruthy();

    chooseOption(/^Start/, '8:00 PM');
    expect(screen.queryByRole('alert')).toBeNull();
    next();
    expect(screen.getByRole('heading', { name: 'Check and send' })).toBeTruthy();
  });
});

describe('New session: how many people', () => {
  const invitees = (count: number) => Array.from({ length: count }, (_, index) => `p${index}`);

  it('lets Private hold up to 10 people and My group or Open up to 50, you included', () => {
    const { maxPeople } = DEFAULT_BOOKING_RULES;
    expect(maxInviteesFor('private', maxPeople)).toBe(9);
    expect(maxInviteesFor('group', maxPeople)).toBe(49);
    expect(maxInviteesFor('open', maxPeople)).toBe(49);
  });

  it('follows the limits the booking rules set', () => {
    expect(maxInviteesFor('private', { private: 4, group: 20, open: 30 })).toBe(3);
  });

  it('flags too many people for the visibility chosen', () => {
    const draft = { ...initialDraft(null), invitees: invitees(10) };
    expect(whoWhenProblems({ ...draft, visibility: 'private' }).who).toBe('tooMany');
    expect(whoWhenProblems({ ...draft, visibility: 'group' }).who).toBeNull();
    expect(
      whoWhenProblems({ ...draft, invitees: invitees(9), visibility: 'private' }).who,
    ).toBeNull();
    expect(whoWhenProblems({ ...draft, invitees: invitees(50), visibility: 'open' }).who).toBe(
      'tooMany',
    );
  });

  it('counts people and hides the search box once the session is full', () => {
    const { rerender } = render(
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        <PartnerPicker labelId="who" value={['sarah']} onChange={vi.fn()} max={9} />
      </NextIntlClientProvider>,
    );
    expect(screen.getByText('2 of 10 people, including you')).toBeTruthy();
    expect(screen.getByRole('combobox')).toBeTruthy();
    rerender(
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        <PartnerPicker labelId="who" value={['sarah']} onChange={vi.fn()} max={1} />
      </NextIntlClientProvider>,
    );
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(
      screen.getByText('This session is full. It holds up to 2 people, including you.'),
    ).toBeTruthy();
  });

  it('shows the limit on each visibility choice', () => {
    renderFlow();
    expect(screen.getByText('Only people you invite. Up to 10 people.')).toBeTruthy();
    expect(
      screen.getByText('Any Final FRCA candidate can ask to join. Up to 50 people.'),
    ).toBeTruthy();
  });
});

describe('New session: sending', () => {
  it('sends the invitation, confirms and returns to the list', async () => {
    renderFlow('ifeoma');
    completeDetails();
    next();
    expect(
      screen.getByText('Ifeoma has 7 days to reply. Until then it shows as Proposed.'),
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Message to Ifeoma (optional)'), {
      target: { value: 'Hi Ifeoma, Thursday evening OK?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }));

    // setInterval is faked here, so let the send's promises settle by hand.
    for (let round = 0; round < 10; round += 1) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    }
    expect(push).toHaveBeenCalledWith('/sessions');
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        examId: 'final-frca',
        subject: 'Physics & clinical measurement',
        kind: 'booked',
        inviteeIds: ['ifeoma'],
        message: 'Hi Ifeoma, Thursday evening OK?',
      }),
    );
    expect(notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Invitation sent',
        description: 'Ifeoma Nwosu has 7 days to reply. We’ll let you know.',
      }),
    );
  });
});

describe('New session on phones', () => {
  it('shows the step as text and a short visibility control', () => {
    globalThis.__mediaMatches = false;
    renderFlow();
    expect(screen.getByText('Step 1 of 3 · Details')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'My group' }));
    expect(
      screen.getByText('Members of Final FRCA, Sep 2027 can ask to join. Up to 50 people.'),
    ).toBeTruthy();
  });
});
