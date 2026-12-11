import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as toast from '@/components/ui/toast';
import {
  loadOnboardingApi,
  type OnboardingAnswers,
  type OnboardingApi,
  type OnboardingProgress,
} from '@/features/onboarding/api';
import { ExamStep } from '@/features/onboarding/steps/exam-step';
import { ProfessionStep } from '@/features/onboarding/steps/profession-step';
import { messages } from '@/i18n/messages';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));

const UK_LOCATION = {
  countries: ['GB'],
  homeCountry: 'GB',
  regionId: 'london',
  timezone: 'Europe/London',
} as const;

function progressWith(answers: OnboardingAnswers = {}): OnboardingProgress {
  return {
    currentStep: 'profession',
    completedSteps: ['welcome', 'location'],
    summaries: {},
    completion: 25,
    answers,
    isFinished: false,
    hasPhoto: false,
  };
}

/** The Exam dropdown's button (the month field's name starts "Exam month"). */
const examTrigger = () => screen.getByRole('button', { name: /^Exam(?! month)/ });
const findExam = () => screen.findByRole('button', { name: /^Exam(?! month)/ }, { timeout: 3_000 });

function renderStep(ui: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

let api: OnboardingApi;

beforeEach(async () => {
  vi.stubEnv('NEXT_PUBLIC_AUTH_MOCK', 'true');
  push.mockClear();
  api = await loadOnboardingApi();
  // Answer straight away instead of with the mock's network delay.
  vi.spyOn(api, 'saveStep').mockResolvedValue(progressWith());
  vi.spyOn(api, 'skipStep').mockResolvedValue(progressWith());
  vi.spyOn(api, 'requestProfession').mockResolvedValue();
  vi.spyOn(api, 'requestExam').mockResolvedValue();
  vi.spyOn(toast.notify, 'success').mockReturnValue('toast');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('ProfessionStep', () => {
  it('requests a missing profession from the link under the fields', async () => {
    const api = await loadOnboardingApi();
    const requestProfession = vi.spyOn(api, 'requestProfession');
    renderStep(<ProfessionStep progress={progressWith()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Request it' }));
    const dialog = await screen.findByRole('dialog', { name: 'Request a profession' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));
    expect(within(dialog).getByText('Enter the name of your profession')).toBeTruthy();

    fireEvent.change(within(dialog).getByLabelText('Profession'), {
      target: { value: 'Physician associate' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));

    await waitFor(() =>
      expect(requestProfession).toHaveBeenCalledWith({ name: 'Physician associate' }),
    );
  });

  it('asks for a category first, then saves a profession from it', async () => {
    renderStep(<ProfessionStep progress={progressWith()} />);

    expect(screen.getByRole('heading', { name: 'What’s your profession?' })).toBeTruthy();
    expect(screen.getByText(/Choose a category, then your profession/)).toBeTruthy();
    expect(screen.getByText('Can’t find your profession?')).toBeTruthy();
    const profession = screen.getByRole('button', { name: /^Profession/ }) as HTMLButtonElement;
    expect(profession.disabled).toBe(true);
    expect(within(profession).getByText('Choose a category first')).toBeTruthy();

    const category = await waitFor(() => {
      const button = screen.getByRole('button', { name: /^Category/ }) as HTMLButtonElement;
      if (button.disabled) throw new Error('not ready');
      return button;
    });
    fireEvent.click(category);
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Medical',
      'Tech',
      'Art',
      'Law',
      'Business & finance',
      'Engineering',
      'Education',
    ]);
    fireEvent.click(screen.getByRole('option', { name: 'Tech' }));

    fireEvent.click(screen.getByRole('button', { name: /^Profession/ }));
    const first = await screen.findByRole('option', { name: 'Software engineer' });
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Software engineer',
      'Data analyst or scientist',
      'Product designer (UX/UI)',
      'Product manager',
      'Cyber security analyst',
      'IT support specialist',
      'DevOps or cloud engineer',
      'Software tester (QA)',
      'Software product manager',
    ]);
    expect(within(first).queryByText('Tech')).toBeNull();
    fireEvent.change(screen.getByRole('combobox', { name: 'Search professions' }), {
      target: { value: 'soft' },
    });
    await waitFor(() =>
      expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
        'Software engineer',
        'Software tester (QA)',
        'Software product manager',
      ]),
    );
    fireEvent.click(screen.getByRole('option', { name: 'Software tester (QA)' }));

    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: /^Educational level/ }) as HTMLButtonElement).disabled,
      ).toBe(false),
    );
    fireEvent.click(screen.getByRole('button', { name: /^Educational level/ }));
    fireEvent.click(screen.getByRole('option', { name: /Postgraduate degree/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() =>
      expect(api.saveStep).toHaveBeenCalledWith('profession', {
        professionId: 'software-tester',
        educationLevelId: 'postgraduate',
      }),
    );
  });

  it('brings back the saved profession under its category, and a new category clears it', async () => {
    renderStep(
      <ProfessionStep
        progress={progressWith({
          profession: { professionId: 'radiographer', educationLevelId: null },
        })}
      />,
    );

    const category = await screen.findByRole('button', { name: /^Category.*Medical/ });
    expect(await screen.findByRole('button', { name: /^Profession.*Radiographer/ })).toBeTruthy();

    fireEvent.click(category);
    fireEvent.click(screen.getByRole('option', { name: 'Law' }));
    expect(
      await screen.findByRole('button', { name: /^Profession.*Choose your profession/ }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() =>
      expect(api.saveStep).toHaveBeenCalledWith('profession', {
        professionId: null,
        educationLevelId: null,
      }),
    );
  });

  it('offers to request a profession that is not in the list', async () => {
    renderStep(
      <ProfessionStep
        progress={progressWith({
          profession: { professionId: 'medical-doctor', educationLevelId: null },
        })}
      />,
    );

    fireEvent.click(await screen.findByRole('button', { name: /^Profession.*Medical doctor/ }));
    fireEvent.change(await screen.findByRole('combobox', { name: 'Search professions' }), {
      target: { value: 'Marine biologist' },
    });

    expect(
      await screen.findByText(
        'No profession called “Marine biologist” yet. Request it and we’ll add it. You can carry on in the meantime.',
        {},
        { timeout: 3_000 },
      ),
    ).toBeTruthy();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Request “Marine biologist”' }, { timeout: 3_000 }),
    );

    await waitFor(() =>
      expect(api.requestProfession).toHaveBeenCalledWith({ name: 'Marine biologist' }),
    );
    await waitFor(() =>
      expect(toast.notify.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Profession request sent' }),
      ),
    );
  });

  it('shows the short educational level on phones', async () => {
    globalThis.__mediaMatches = false;
    renderStep(
      <ProfessionStep
        progress={progressWith({
          profession: { professionId: null, educationLevelId: 'postgraduate' },
        })}
      />,
    );

    expect(await screen.findByText('Postgraduate degree')).toBeTruthy();
    expect(screen.queryByText('Postgraduate degree (Master’s or equivalent)')).toBeNull();
  });

  it('can be skipped', async () => {
    renderStep(<ProfessionStep progress={progressWith()} />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Skip' })[0]!);

    await waitFor(() => expect(api.skipStep).toHaveBeenCalledWith('profession'));
  });
});

describe('ExamStep', () => {
  const ukProgress = () => progressWith({ location: UK_LOCATION });

  it('shows skeletons and disables Continue while the exams load', () => {
    vi.spyOn(api, 'listExams').mockReturnValue(new Promise(() => undefined));
    renderStep(<ExamStep progress={ukProgress()} />);

    expect(
      screen.getByText(
        'Showing exams in the United Kingdom. You can add more exams later from the Exam directory.',
      ),
    ).toBeTruthy();
    expect(screen.getByText('Loading exams for the United Kingdom…')).toBeTruthy();
    expect(screen.queryByText('Optional')).toBeNull();
    expect((screen.getByRole('button', { name: 'Continue' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull();
  });

  it('asks for an exam before continuing', async () => {
    renderStep(<ExamStep progress={ukProgress()} />);
    await findExam();

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(
      await screen.findByText('Choose an exam to continue, or request yours if it isn’t listed'),
    ).toBeTruthy();
    // The error is read out with the field.
    const description = (examTrigger().getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' ');
    expect(description).toContain('Choose an exam to continue');
    expect(api.saveStep).not.toHaveBeenCalled();
  });

  it('saves the exam and month', async () => {
    renderStep(<ExamStep progress={ukProgress()} />);
    const exam = await findExam();

    fireEvent.click(exam);
    fireEvent.click(screen.getByRole('option', { name: 'Final FRCA' }));
    fireEvent.click(screen.getByRole('button', { name: /^Exam month/ }));
    const [firstMonth] = within(screen.getByRole('listbox', { name: 'Exam month' })).getAllByRole(
      'option',
    );
    fireEvent.click(firstMonth!);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    await waitFor(() =>
      expect(api.saveStep).toHaveBeenCalledWith('exam', {
        exams: [{ examId: 'gb-final-frca', month }],
      }),
    );
  });

  it('adds a second exam and promotes it when the primary is removed', async () => {
    renderStep(
      <ExamStep
        progress={progressWith({
          location: UK_LOCATION,
          exam: { exams: [{ examId: 'gb-final-frca', month: '2027-09' }] },
        })}
      />,
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Add another exam' }, { timeout: 3_000 }),
    );

    expect(screen.getByText('Final FRCA · Sep 2027')).toBeTruthy();
    expect(screen.getByText('Primary')).toBeTruthy();
    expect(screen.getByText('Exam month: September 2027')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Second exam' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add another exam' })).toBeNull();

    const second = examTrigger();
    fireEvent.click(second);
    fireEvent.click(screen.getByRole('option', { name: 'FFICM Final' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Final FRCA' }));

    expect(screen.queryByRole('heading', { name: 'Second exam' })).toBeNull();
    expect(screen.queryByText('Primary')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() =>
      expect(api.saveStep).toHaveBeenCalledWith('exam', {
        exams: [{ examId: 'gb-fficm-final', month: null }],
      }),
    );
  });

  it('is a plain dropdown of the listed exams, with no search', async () => {
    renderStep(<ExamStep progress={ukProgress()} />);
    fireEvent.click(await findExam());

    expect(screen.queryByRole('combobox', { name: /exam/i })).toBeNull();
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.getByRole('option', { name: 'Final FRCA' })).toBeTruthy();
  });

  it('requests a missing exam from the link under the fields', async () => {
    renderStep(<ExamStep progress={ukProgress()} />);
    await findExam();

    fireEvent.click(screen.getByRole('button', { name: 'Request it' }));

    const dialog = await screen.findByRole('dialog', { name: 'Request an exam' });
    fireEvent.change(within(dialog).getByLabelText('Exam name'), {
      target: { value: 'MRCOG Part 3' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));

    await waitFor(() =>
      expect(api.requestExam).toHaveBeenCalledWith({
        country: 'GB',
        name: 'MRCOG Part 3',
        details: '',
      }),
    );
    await waitFor(() =>
      expect(toast.notify.success).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Exam request sent',
          description: 'We’ll email you when MRCOG Part 3 is available.',
        }),
      ),
    );
  });

  it('lets the candidate continue without an exam once they have requested theirs', async () => {
    renderStep(<ExamStep progress={ukProgress()} />);
    await findExam();

    fireEvent.click(screen.getByRole('button', { name: 'Request it' }));
    const dialog = await screen.findByRole('dialog', { name: 'Request an exam' });
    fireEvent.change(within(dialog).getByLabelText('Exam name'), {
      target: { value: 'MRCOG Part 3' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));

    expect(await screen.findByText('Exam requested')).toBeTruthy();
    expect(
      screen.getByText(
        'We’ll email you when MRCOG Part 3 is added. You can continue without choosing an exam, or pick the closest one for now.',
      ),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() =>
      expect(api.saveStep).toHaveBeenCalledWith('exam', {
        exams: [],
        requestedExams: ['MRCOG Part 3'],
      }),
    );
  });

  it('keeps a saved request so the step stays optional when the candidate returns', async () => {
    renderStep(
      <ExamStep
        progress={progressWith({
          location: UK_LOCATION,
          exam: { exams: [], requestedExams: ['MRCOG Part 3'] },
        })}
      />,
    );
    await findExam();
    expect(screen.getByText('Exam requested')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() =>
      expect(api.saveStep).toHaveBeenCalledWith('exam', {
        exams: [],
        requestedExams: ['MRCOG Part 3'],
      }),
    );
  });

  it('requires an exam name in the request popup', async () => {
    renderStep(<ExamStep progress={ukProgress()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Request it' }, { timeout: 3_000 }));

    const dialog = await screen.findByRole('dialog', { name: 'Request an exam' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));

    expect(await within(dialog).findByText('Enter the exam’s name.')).toBeTruthy();
    expect(api.requestExam).not.toHaveBeenCalled();
  });

  it('keeps the request popup open with an error when sending fails', async () => {
    vi.mocked(api.requestExam).mockRejectedValueOnce(new Error('offline'));
    renderStep(<ExamStep progress={ukProgress()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Request it' }, { timeout: 3_000 }));

    const dialog = await screen.findByRole('dialog', { name: 'Request an exam' });
    expect(within(dialog).queryByRole('button', { name: /^Category/ })).toBeNull();
    fireEvent.change(within(dialog).getByLabelText('Exam name'), {
      target: { value: 'MRCOG Part 3' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));

    expect(await within(dialog).findByText('We couldn’t send your request')).toBeTruthy();
    expect(toast.notify.success).not.toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Exam request sent' }),
    );
    expect(screen.queryByText('Exam requested')).toBeNull();
  });
});
