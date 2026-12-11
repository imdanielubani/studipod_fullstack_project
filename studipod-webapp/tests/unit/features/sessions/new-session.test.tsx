import { fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NewSessionFlow } from '@/features/sessions/components/new-session/new-session-flow';
import {
  addMinutes,
  buildProposedSessions,
  findClash,
  initialDraft,
  parseCustomMinutes,
} from '@/features/sessions/components/new-session/new-session-data';
import { UPCOMING_SESSIONS } from '@/features/sessions/lib/sample-sessions';
import { useSessionsStore } from '@/features/sessions/lib/sessions-store';
import { messages } from '@/i18n/messages';

const notifySuccess = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: { success: (content: unknown) => notifySuccess(content), dismiss: vi.fn() },
}));

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/sessions/new',
}));

function renderFlow(inviteeId: string | null = null) {
  return render(
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      <NewSessionFlow inviteeId={inviteeId} />
    </NextIntlClientProvider>,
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

beforeEach(() => {
  useSessionsStore.getState().reset();
  notifySuccess.mockClear();
  push.mockClear();
  globalThis.__mediaMatches = true;
});

afterEach(() => {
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

  it('builds a Proposed session per invitee, grouped by date', () => {
    const draft = { ...initialDraft('ifeoma'), subject: 'Physiology' };
    const [session] = buildProposedSessions(draft);
    expect(session).toMatchObject({
      partnerId: 'ifeoma',
      status: 'proposed',
      date: 'Thu 3 Dec',
      start: '19:00',
      end: '20:00',
      group: 'nextWeek',
      expires: 'Thu 3 Dec',
      joinOpensAt: '18:50',
    });
    expect(session?.timeline[0]).toEqual({ kind: 'proposed', by: 'you', at: 'Just now' });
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
    chooseOption(/^Start/, '19:00');
    expect(screen.getByRole('alert').textContent).toContain(
      'This clashes with Exam practice with Chidi Okafor',
    );
    const nextButton = screen.getByRole('button', { name: 'Next' }) as HTMLButtonElement;
    expect(nextButton.disabled).toBe(true);
    expect(screen.getByText('Tue 1 Dec · 19:00 · clashes')).toBeTruthy();

    chooseOption(/^Start/, '20:00');
    expect(screen.queryByRole('alert')).toBeNull();
    next();
    expect(screen.getByRole('heading', { name: 'Check and send' })).toBeTruthy();
  });
});

describe('New session: sending', () => {
  it('adds a Proposed session, confirms and returns to the list', () => {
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

    const added = useSessionsStore
      .getState()
      .upcoming.find((session) => session.partnerId === 'ifeoma');
    expect(added).toMatchObject({
      status: 'proposed',
      subject: 'Physics & clinical measurement',
      date: 'Thu 3 Dec',
    });
    expect(notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Invitation sent',
        description: 'Ifeoma Nwosu has 7 days to reply. We’ll let you know.',
      }),
    );
    expect(push).toHaveBeenCalledWith('/sessions');
  });

  it('Practise now invites an online partner without choosing a time', () => {
    renderFlow();
    fireEvent.click(screen.getByRole('radio', { name: /Practise now/ }));
    completeDetails();
    next();
    expect(screen.getByText('Choose who to practise with.')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /Tom Walker/ }));
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }));
    const added = useSessionsStore
      .getState()
      .upcoming.find((session) => session.partnerId === 'tom');
    expect(added).toMatchObject({ status: 'proposed', group: 'today', isToday: true });
  });
});

describe('New session on phones', () => {
  it('shows the step as text and a short visibility control', () => {
    globalThis.__mediaMatches = false;
    renderFlow();
    expect(screen.getByText('Step 1 of 3 · Details')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'My group' }));
    expect(screen.getByText('Members of Final FRCA, Sep 2027 can ask to join')).toBeTruthy();
  });
});
