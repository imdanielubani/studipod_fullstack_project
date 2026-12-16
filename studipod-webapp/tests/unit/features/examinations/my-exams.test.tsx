import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ExamsModule from '@/features/examinations/api';
import { usePageHeaderStore } from '@/features/app-shell/lib/page-header';
import { MyExamPage } from '@/features/examinations/components/exam-detail';
import { MyExams } from '@/features/examinations/components/my-exams';
import { parseDetailTab } from '@/features/examinations/lib/exam-detail-tabs';
import { examSchedule } from '@/features/examinations/lib/exam-schedule';
import { useRecentlyAdded } from '@/features/examinations/lib/recently-added';
import { ApiError } from '@/lib/api/api-error';
import { useSessionStore } from '@/stores/session-store';

import {
  examsApi,
  NOT_FOUND,
  NotFoundBoundary,
  renderWithProviders,
  resetExamsApi,
} from './exams-test-utils';

vi.mock('@/features/examinations/api', async (importOriginal) => {
  const actual = await importOriginal<typeof ExamsModule>();
  const { examsApi: api } = await import('./exams-test-utils');
  return { ...actual, loadExamsApi: () => Promise.resolve(api.current) };
});

const notifySuccess = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: { success: (content: unknown) => notifySuccess(content), dismiss: vi.fn() },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/my-exams',
  notFound: () => {
    throw new Error(NOT_FOUND);
  },
}));

const renderList = () => renderWithProviders(<MyExams />);
const renderExam = (id: string) =>
  renderWithProviders(
    <NotFoundBoundary>
      <MyExamPage examId={id} initialTab="overview" />
    </NotFoundBoundary>,
  );

beforeEach(() => {
  // Thu 26 Nov 2026, 16:45 on the device, as in the design.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 10, 26, 16, 45));
  notifySuccess.mockClear();
  resetExamsApi();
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
        homeIntroSeen: true,
      },
    },
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('exam helpers', () => {
  it('accepts only known tabs', () => {
    expect(parseDetailTab('subjects')).toBe('subjects');
    expect(parseDetailTab(['subjects'])).toBe('overview');
    expect(parseDetailTab('history')).toBe('overview');
  });

  it('shows the next exam day, else the last, else the month', () => {
    const now = new Date(2027, 8, 16);
    expect(
      examSchedule({ examDays: ['2027-09-15', '2027-09-17'], examMonth: '2027-09' }, now),
    ).toEqual({ kind: 'day', date: '2027-09-17' });
    expect(examSchedule({ examDays: ['2027-09-15'], examMonth: '2027-09' }, now)).toEqual({
      kind: 'day',
      date: '2027-09-15',
    });
    expect(examSchedule({ examDays: [], examMonth: '2028-04' }, now)).toEqual({
      kind: 'month',
      month: '2028-04',
    });
    expect(examSchedule({ examDays: [], examMonth: null }, now)).toEqual({ kind: 'none' });
  });
});

describe('MyExams', () => {
  it('lists the exams with their dates and counts, and a way to add more', async () => {
    renderList();

    const list = await screen.findByRole('list', { name: 'Your exams' });
    expect(screen.getByRole('heading', { level: 1, name: 'My examinations' })).toBeTruthy();
    const card = within(list).getByRole('listitem', { name: 'Final FRCA' });
    expect(within(card).getByText('United Kingdom')).toBeTruthy();
    expect(within(card).getByText('Exam day 15 Sep 2027')).toBeTruthy();
    expect(within(card).getByText('293 days to go')).toBeTruthy();
    expect(within(card).getByText('Weak area')).toBeTruthy();
    expect(within(card).getByRole('link', { name: 'Open Final FRCA' }).getAttribute('href')).toBe(
      '/my-exams/gb-final-frca',
    );
    const second = within(list).getByRole('listitem', { name: 'FFICM Final' });
    expect(within(second).getByText('Sitting in April 2028')).toBeTruthy();
    expect(
      screen.getAllByRole('link', { name: /Browse exam directory/ })[0]?.getAttribute('href'),
    ).toBe('/exams');
    expect(usePageHeaderStore.getState().header).toMatchObject({
      title: 'My examinations',
      hasTabBar: true,
    });
  });

  it('lists hundreds of exams 20 at a time, with a search', async () => {
    const [first] = await examsApi.current.listMyExams();
    const many = Array.from({ length: 312 }, (_, index) => ({
      ...first!,
      id: `exam-${index + 1}`,
      name: `Exam number ${index + 1}`,
      isPrimary: index === 0,
    }));
    vi.spyOn(examsApi.current, 'listMyExams').mockResolvedValue(many);
    renderList();

    const list = await screen.findByRole('list', { name: 'Your exams' });
    expect(within(list).getAllByRole('listitem', { name: /^Exam number/ })).toHaveLength(20);
    expect(screen.getByText('Showing 20 of 312')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(within(list).getAllByRole('listitem', { name: /^Exam number/ })).toHaveLength(40);

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search your exams' }), {
      target: { value: 'number 31' },
    });
    // 31 and 310 to 312.
    expect(within(list).getAllByRole('listitem', { name: /^Exam number/ })).toHaveLength(4);
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search your exams' }), {
      target: { value: 'zzz' },
    });
    expect(screen.getByText('None of your exams match “zzz”.')).toBeTruthy();
  });

  it('offers only View details for the last exam', async () => {
    await examsApi.current.removeMyExam('gb-fficm-final');
    renderList();
    fireEvent.click(await screen.findByRole('button', { name: 'More actions for Final FRCA' }));
    const menu = screen.getByRole('menu', { name: 'More actions for Final FRCA' });
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['View details']);
  });

  it('marks an exam added from the directory as new', async () => {
    await examsApi.current.addMyExam('gb-primary-frca');
    useRecentlyAdded.getState().add('gb-primary-frca');
    renderList();
    const card = await screen.findByRole('listitem', { name: 'Primary FRCA' });
    expect(within(card).getByText('New')).toBeTruthy();
    expect(within(card).getByText('Exam date not set')).toBeTruthy();
  });

  it('requests an exam in the same popup as the Exam directory, and says so', async () => {
    const requestExam = vi.spyOn(examsApi.current, 'requestExam');
    renderList();
    await screen.findByRole('list', { name: 'Your exams' });
    fireEvent.click(screen.getByRole('button', { name: 'Request an exam' }));

    const dialog = screen.getByRole('dialog', { name: 'Request an exam' });
    await waitFor(() =>
      expect(within(dialog).getByRole('button', { name: /^Category/ }).textContent).toContain(
        'Medical',
      ),
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));
    expect(within(dialog).getByText('Enter the exam’s name.')).toBeTruthy();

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
    expect(requestExam).toHaveBeenCalledWith({
      category: 'medical',
      country: 'GB',
      name: 'MRCEM Primary',
      details: '',
    });
  });

  it('removes an exam after confirmation and says so', async () => {
    renderList();
    fireEvent.click(await screen.findByRole('button', { name: 'More actions for FFICM Final' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove exam' }));

    const dialog = screen.getByRole('alertdialog', { name: 'Remove FFICM Final?' });
    expect(dialog.textContent).toContain('Past sessions stay in your history.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove exam' }));

    await waitFor(() => expect(screen.queryByRole('listitem', { name: 'FFICM Final' })).toBeNull());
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

  it('keeps the popup open and says why when removing fails', async () => {
    vi.spyOn(examsApi.current, 'removeMyExam').mockRejectedValue(
      new ApiError({ status: 409, code: 'MY_EXAMS_LAST_EXAM', message: 'last' }),
    );
    renderList();
    fireEvent.click(await screen.findByRole('button', { name: 'More actions for FFICM Final' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove exam' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Remove FFICM Final?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove exam' }));

    expect(
      await within(dialog).findByText(
        'This is your only exam, so it can’t be removed. Add another exam first.',
      ),
    ).toBeTruthy();
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('keeps the exam when removal is cancelled', async () => {
    renderList();
    fireEvent.click(await screen.findByRole('button', { name: 'More actions for FFICM Final' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove exam' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('listitem', { name: 'FFICM Final' })).toBeTruthy();
  });

  it('shows an error with its reference, and recovers on Try again', async () => {
    const listMyExams = vi
      .spyOn(examsApi.current, 'listMyExams')
      .mockRejectedValue(
        new ApiError({ status: 500, code: 'INTERNAL', message: 'down', requestId: 'req-42' }),
      );
    renderList();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('We couldn’t load your exams');
    expect(alert.textContent).toContain('Error reference: req-42');
    listMyExams.mockRestore();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('listitem', { name: 'Final FRCA' })).toBeTruthy();
  });

  it('shows skeletons while loading', () => {
    renderList();
    expect(screen.getByRole('status').getAttribute('aria-busy')).toBe('true');
    expect(screen.getByText('Loading your exams…')).toBeTruthy();
  });
});

describe('MyExamPage', () => {
  it('shows preparation counts, subjects with weak areas, and the exam’s details', async () => {
    renderExam('gb-final-frca');

    expect(await screen.findByRole('heading', { level: 1, name: 'Final FRCA' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Overview' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    const table = screen.getByRole('table');
    const physics = within(table).getByRole('row', { name: /Physics & clinical measurement/ });
    expect(within(physics).getByText('Weak area')).toBeTruthy();
    expect(within(physics).getByText('Not yet')).toBeTruthy();

    const upcoming = screen.getByRole('region', { name: 'Upcoming for this exam' });
    expect(within(upcoming).getByText('No sessions booked for this exam yet.')).toBeTruthy();
    const details = screen.getByRole('region', { name: 'Exam details' });
    expect(within(details).getByText('Royal College of Anaesthetists')).toBeTruthy();
    expect(within(details).getByText('15 Sep 2027')).toBeTruthy();
    expect(usePageHeaderStore.getState().header).toMatchObject({
      title: 'Final FRCA',
      backHref: '/my-exams',
      hasTabBar: false,
    });
  });

  it('saves subjects and weak areas, and the overview follows', async () => {
    const saveSubjects = vi.spyOn(examsApi.current, 'saveSubjects');
    renderExam('gb-final-frca');
    fireEvent.click(await screen.findByRole('tab', { name: 'Subjects & topics' }));
    expect(window.location.search).toBe('?tab=subjects');

    fireEvent.click(
      screen.getAllByRole('button', { name: 'Remove Physics & clinical measurement' })[1]!,
    );
    const input = screen.getByRole('textbox', { name: 'Subjects you’re revising' });
    fireEvent.change(input, { target: { value: 'Neuroanaesthesia' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Changes saved' }),
      ),
    );
    expect(saveSubjects).toHaveBeenCalledWith('gb-final-frca', {
      subjects: [
        'Clinical anaesthesia',
        'Pharmacology',
        'Physics & clinical measurement',
        'Neuroanaesthesia',
      ],
      weakAreas: [],
    });
    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }));
    const table = screen.getByRole('table');
    expect(within(table).getByRole('row', { name: /Neuroanaesthesia/ })).toBeTruthy();
    const physics = within(table).getByRole('row', { name: /Physics & clinical measurement/ });
    expect(within(physics).queryByText('Weak area')).toBeNull();
  });

  it('keeps the edits and says why when saving fails', async () => {
    renderExam('gb-final-frca');
    fireEvent.click(await screen.findByRole('tab', { name: 'Subjects & topics' }));
    const input = screen.getByRole('textbox', { name: 'Subjects you’re revising' });
    fireEvent.change(input, { target: { value: 'Will fail' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('We couldn’t save your changes')).toBeTruthy();
    expect(screen.getAllByText('Will fail').length).toBeGreaterThan(0);
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('locks booking until the email is verified', async () => {
    useSessionStore.setState((state) => ({
      session: state.session && {
        ...state.session,
        candidate: { ...state.session.candidate, emailVerified: false },
      },
    }));
    renderExam('gb-final-frca');
    const book = await screen.findByRole('button', { name: 'Book a session' });
    expect(book).toHaveProperty('disabled', true);
    expect(book.getAttribute('aria-describedby')).toBeTruthy();
  });

  it('shows not found for an exam the candidate isn’t preparing for', async () => {
    renderExam('gb-plab-1');
    expect(await screen.findByText('Page not found')).toBeTruthy();
  });
});
