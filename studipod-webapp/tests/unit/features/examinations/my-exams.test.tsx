import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { usePageHeaderStore } from '@/features/app-shell/lib/page-header';
import { ExamDetail } from '@/features/examinations/components/exam-detail';
import { MyExams } from '@/features/examinations/components/my-exams';
import {
  applySubjectEdits,
  FINAL_FRCA,
  findSampleExam,
  parseDetailTab,
  parseExamsPreview,
  subjectShare,
  type ExamsPreview,
} from '@/features/examinations/lib/sample-exams';
import { messages } from '@/i18n/messages';
import { useSessionStore } from '@/stores/session-store';

const notifySuccess = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: { success: (content: unknown) => notifySuccess(content), dismiss: vi.fn() },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/my-exams',
}));

function renderWithIntl(ui: ReactElement) {
  return render(
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      {ui}
    </NextIntlClientProvider>,
  );
}

const renderList = (preview: ExamsPreview = 'default') =>
  renderWithIntl(<MyExams preview={preview} />);

beforeEach(() => {
  // Thu 26 Nov 2026, 16:45 on the device, as in the design.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 10, 26, 16, 45));
  notifySuccess.mockClear();
  useSessionStore.setState({
    session: {
      accessToken: 't',
      accessTokenExpiresAt: '2099-01-01T00:00:00Z',
      candidate: {
        id: 'c1',
        email: 'daniel@example.com',
        firstName: 'Daniel',
        lastName: 'Ubani',
        emailVerified: true,
        onboardingCompleted: true,
      },
    },
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('sample exams', () => {
  it('accepts only known previews and tabs', () => {
    expect(parseExamsPreview('added')).toBe('added');
    expect(parseExamsPreview(['added'])).toBe('default');
    expect(parseExamsPreview('admin')).toBe('default');
    expect(parseDetailTab('subjects')).toBe('subjects');
    expect(parseDetailTab('history')).toBe('overview');
  });

  it('finds exams by id only', () => {
    expect(findSampleExam('final-frca')?.name).toBe('Final FRCA');
    expect(findSampleExam('toString')).toBeNull();
  });

  it('keeps session history for kept subjects and starts new ones unpractised', () => {
    const edited = applySubjectEdits(FINAL_FRCA, ['pharmacology', 'Neuroanaesthesia'], []);
    expect(edited.subjects).toEqual([
      { name: 'Pharmacology', sessions: 6, lastPractisedDaysAgo: 8 },
      { name: 'Neuroanaesthesia', sessions: 0, lastPractisedDaysAgo: null },
    ]);
    expect(edited.weakAreas).toEqual([]);
    expect(edited.sessions).toBe(19);
    expect(FINAL_FRCA.subjects).toHaveLength(6);
  });

  it('measures each subject against the most practised one', () => {
    const [clinical, pharmacology] = FINAL_FRCA.subjects;
    expect(subjectShare(pharmacology!, FINAL_FRCA.subjects)).toBe(1);
    expect(subjectShare(clinical!, FINAL_FRCA.subjects)).toBeCloseTo(5 / 6);
    expect(subjectShare(clinical!, [{ ...clinical!, sessions: 0 }])).toBe(0);
  });
});

describe('MyExams', () => {
  it('lists the exam with its dates and counts, and a way to add more', () => {
    renderList();

    expect(screen.getByRole('heading', { level: 1, name: 'My examinations' })).toBeTruthy();
    const list = screen.getByRole('list', { name: 'Your exams' });
    const card = within(list).getByRole('listitem', { name: 'Final FRCA' });
    expect(within(card).getByText('Exam day 15 Sep 2027')).toBeTruthy();
    expect(within(card).getByText('293 days to go')).toBeTruthy();
    expect(within(card).getByText('19')).toBeTruthy();
    expect(within(card).getByText('Weak areas')).toBeTruthy();
    expect(within(card).getByRole('link', { name: 'Open Final FRCA' }).getAttribute('href')).toBe(
      '/my-exams/final-frca',
    );
    expect(
      screen.getAllByRole('link', { name: /Browse exam directory/ })[0]?.getAttribute('href'),
    ).toBe('/exams');
    expect(usePageHeaderStore.getState().header).toMatchObject({
      title: 'My examinations',
      hasTabBar: true,
    });
  });

  it('offers only View details for the last exam', () => {
    renderList();
    fireEvent.click(screen.getByRole('button', { name: 'More actions for Final FRCA' }));
    const menu = screen.getByRole('menu', { name: 'More actions for Final FRCA' });
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['View details']);
  });

  it('confirms a newly added exam and marks it new', () => {
    renderList('added');
    expect(screen.getByText('New')).toBeTruthy();
    expect(notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Exam added',
        description: 'FFICM Final is in your list. You can find partners for it now.',
      }),
    );
  });

  it('requests an exam in the same popup as the Exam directory, and says so', async () => {
    renderList();
    fireEvent.click(screen.getByRole('button', { name: 'Request an exam' }));

    const dialog = screen.getByRole('dialog', { name: 'Request an exam' });
    expect(within(dialog).getByRole('button', { name: /^Category/ }).textContent).toContain(
      'Medical',
    );
    expect(within(dialog).getByRole('button', { name: /^Country/ }).textContent).toContain(
      'United Kingdom',
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));
    expect(within(dialog).getByText('Enter the exam’s name.')).toBeTruthy();
    expect(notifySuccess).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText('Exam name'), {
      target: { value: 'MRCEM Primary' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));

    await waitFor(() =>
      expect(notifySuccess).toHaveBeenLastCalledWith(
        expect.objectContaining({
          title: 'Request sent',
          description: 'We’ll email you when MRCEM Primary is in the directory.',
        }),
      ),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Request an exam' })).toBeNull(),
    );
  });

  it('opens the request popup from the phone “Request it” line too', () => {
    renderList();
    fireEvent.click(screen.getByRole('button', { name: 'Request it' }));
    expect(screen.getByRole('dialog', { name: 'Request an exam' })).toBeTruthy();
  });

  it('removes an exam after confirmation and says so', async () => {
    renderList('added');
    fireEvent.click(screen.getByRole('button', { name: 'More actions for FFICM Final' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove exam' }));

    const dialog = screen.getByRole('alertdialog', { name: 'Remove FFICM Final?' });
    expect(dialog.textContent).toContain('Past sessions stay in your history.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove exam' }));

    expect(screen.queryByRole('listitem', { name: 'FFICM Final' })).toBeNull();
    expect(notifySuccess).toHaveBeenLastCalledWith(
      expect.objectContaining({
        title: 'Exam removed',
        description: 'FFICM Final was removed from your list.',
      }),
    );
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { level: 1, name: 'My examinations' }),
      ),
    );
  });

  it('keeps the exam when removal is cancelled', () => {
    renderList('added');
    fireEvent.click(screen.getByRole('button', { name: 'More actions for FFICM Final' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove exam' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('listitem', { name: 'FFICM Final' })).toBeTruthy();
  });

  it('shows an error with a reference, and recovers on Try again', () => {
    renderList('error');
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('We couldn’t load your exams');
    expect(alert.textContent).toContain('Error reference: 9QX2-07');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByRole('listitem', { name: 'Final FRCA' })).toBeTruthy();
  });

  it('shows skeletons while loading', () => {
    renderList('loading');
    expect(screen.getByRole('status').getAttribute('aria-busy')).toBe('true');
    expect(screen.getByText('Loading your exams…')).toBeTruthy();
  });
});

describe('ExamDetail', () => {
  it('shows preparation counts, subjects with weak areas, upcoming sessions and details', () => {
    renderWithIntl(<ExamDetail exam={FINAL_FRCA} initialTab="overview" />);

    expect(screen.getByRole('heading', { level: 1, name: 'Final FRCA' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Overview' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.getByText('Chidi, Sarah, Rahul, Ben')).toBeTruthy();
    expect(screen.getByText('17 h 25 m practised')).toBeTruthy();

    const table = screen.getByRole('table');
    const physics = within(table).getByRole('row', { name: /Physics & clinical measurement/ });
    expect(within(physics).getByText('Weak area')).toBeTruthy();
    expect(within(physics).getByText('Mon 23 Nov')).toBeTruthy();

    const upcoming = screen.getByRole('region', { name: 'Upcoming for this exam' });
    expect(within(upcoming).getByText('Today · 19:00 · Sarah K.')).toBeTruthy();
    expect(within(upcoming).getByText('Sat 28 Nov · 10:00 · Rahul P.')).toBeTruthy();
    expect(usePageHeaderStore.getState().header).toMatchObject({
      title: 'Final FRCA',
      backHref: '/my-exams',
      hasTabBar: false,
    });
  });

  it('edits subjects and weak areas, and the overview follows on save', () => {
    renderWithIntl(<ExamDetail exam={FINAL_FRCA} initialTab="overview" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Subjects & topics' }));
    expect(window.location.search).toBe('?tab=subjects');

    fireEvent.click(screen.getAllByRole('button', { name: 'Remove Paediatric anaesthesia' })[1]!);
    const input = screen.getByRole('textbox', { name: 'Subjects you’re revising' });
    fireEvent.change(input, { target: { value: 'Neuroanaesthesia' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(notifySuccess).toHaveBeenCalledWith(expect.objectContaining({ title: 'Changes saved' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }));
    const table = screen.getByRole('table');
    expect(within(table).getByRole('row', { name: /Neuroanaesthesia/ }).textContent).toContain(
      'Not yet',
    );
    const paediatric = within(table).getByRole('row', { name: /Paediatric anaesthesia/ });
    expect(within(paediatric).queryByText('Weak area')).toBeNull();
  });

  it('locks booking until the email is verified', () => {
    useSessionStore.setState((state) => ({
      session: state.session && {
        ...state.session,
        candidate: { ...state.session.candidate, emailVerified: false },
      },
    }));
    renderWithIntl(<ExamDetail exam={FINAL_FRCA} initialTab="overview" />);
    const book = screen.getByRole('button', { name: 'Book a session' });
    expect(book).toHaveProperty('disabled', true);
    expect(book.getAttribute('aria-describedby')).toBeTruthy();
  });
});
