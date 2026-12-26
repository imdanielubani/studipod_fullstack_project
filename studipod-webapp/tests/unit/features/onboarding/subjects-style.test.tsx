import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { loadOnboardingApi, type OnboardingProgress } from '@/features/onboarding/api';
import { addChip, removeChip } from '@/features/onboarding/components/subjects/chip-list';
import { StudyStyleStep } from '@/features/onboarding/steps/study-style-step';
import { SubjectsStep } from '@/features/onboarding/steps/subjects-step';
import { messages } from '@/i18n/messages';

vi.mock('@/features/onboarding/api', async (importOriginal) => {
  const { createMockOnboardingApi } =
    await import('../../../support/mocks/onboarding/mock-onboarding-api');
  const api = createMockOnboardingApi();
  return {
    ...(await importOriginal<Record<string, unknown>>()),
    loadOnboardingApi: () => Promise.resolve(api),
  };
});

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));

const SAVE_TIMEOUT = { timeout: 3_000 };

function progressWith(answers: OnboardingProgress['answers']): OnboardingProgress {
  return {
    currentStep: 'subjects',
    completedSteps: ['welcome', 'location', 'profession', 'exam'],
    summaries: {},
    completion: 55,
    answers,
    isFinished: false,
    hasPhoto: false,
  };
}

const FRCA_PROGRESS = progressWith({
  location: { countries: ['GB'], homeCountry: 'GB', regionId: 'london', timezone: 'Europe/London' },
  exam: { exams: [{ examId: 'gb-final-frca', month: '2027-09' }] },
});

function renderStep(ui: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

async function spyOnSave() {
  const api = await loadOnboardingApi();
  return vi.spyOn(api, 'saveStep');
}

beforeEach(() => {
  push.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('chip list helpers', () => {
  it('trims, ignores empty values and case-insensitive repeats', () => {
    const start = ['Physiology'];
    expect(addChip(start, '  Pharmacology ')).toEqual(['Physiology', 'Pharmacology']);
    expect(addChip(start, '   ')).toBe(start);
    expect(addChip(start, 'PHYSIOLOGY')).toBe(start);
    expect(removeChip(['a', 'b', 'c'], 1)).toEqual(['a', 'c']);
  });
});

describe('SubjectsStep', () => {
  it('names the primary exam in the subtitle', async () => {
    renderStep(<SubjectsStep progress={FRCA_PROGRESS} />);
    expect(
      await screen.findByText(/revising for Final FRCA, then the areas/, {}, SAVE_TIMEOUT),
    ).toBeTruthy();
  });

  it('falls back to “your exam” when no exam was chosen', () => {
    renderStep(<SubjectsStep progress={progressWith({})} />);
    expect(screen.getByText(/revising for your exam, then the areas/)).toBeTruthy();
    expect(screen.getAllByText('None yet')).toHaveLength(2);
  });

  it('adds chips with Enter or Add, without submitting, and keeps focus', () => {
    renderStep(<SubjectsStep progress={progressWith({})} />);
    const input = screen.getByRole('textbox', { name: 'Subjects you’re revising' });

    input.focus();
    fireEvent.change(input, { target: { value: '  Physiology ' } });
    const notPrevented = fireEvent.keyDown(input, { key: 'Enter' });
    expect(notPrevented).toBe(false);
    expect(screen.getByRole('button', { name: 'Remove Physiology' })).toBeTruthy();
    expect((input as HTMLInputElement).value).toBe('');
    expect(document.activeElement).toBe(input);

    fireEvent.change(input, { target: { value: 'physiology' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add subject' }));
    expect(screen.getAllByRole('button', { name: /^Remove/ })).toHaveLength(1);
    expect(screen.getByText('1 added')).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
    expect(input.getAttribute('maxLength')).toBe('60');
  });

  it('moves focus to the next chip, then the input, after removing', () => {
    renderStep(
      <SubjectsStep
        progress={progressWith({
          subjects: { subjects: ['Physiology', 'Pharmacology'], weakAreas: [] },
        })}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Remove Physiology' }));
    const next = screen.getByRole('button', { name: 'Remove Pharmacology' });
    expect(document.activeElement).toBe(next);

    fireEvent.click(next);
    expect(document.activeElement).toBe(
      screen.getByRole('textbox', { name: 'Subjects you’re revising' }),
    );
    expect(screen.queryByRole('list', { name: 'Subjects you’re revising' })).toBeNull();
  });

  it('saves both lists and moves on', async () => {
    const saveStep = await spyOnSave();
    renderStep(<SubjectsStep progress={progressWith({})} />);

    const weak = screen.getByRole('textbox', { name: 'Your weak areas' });
    expect(weak.getAttribute('aria-describedby')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Subjects you’re revising' }), {
      target: { value: 'Physiology' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add subject' }));
    fireEvent.change(weak, { target: { value: 'Paediatric anaesthesia' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add weak area' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() =>
      expect(saveStep).toHaveBeenCalledWith('subjects', {
        subjects: ['Physiology'],
        weakAreas: ['Paediatric anaesthesia'],
      }),
    );
    // Saving: inputs and Add are disabled, the helper is hidden.
    await waitFor(() =>
      expect(
        (screen.getByRole('textbox', { name: 'Your weak areas' }) as HTMLInputElement).disabled,
      ).toBe(true),
    );
    expect(screen.queryByText(/strong where you’re weak/)).toBeNull();
    await waitFor(() => expect(push).toHaveBeenCalled(), SAVE_TIMEOUT);
  });

  it('shows the alert and Try again when saving fails, without the helper', async () => {
    renderStep(
      <SubjectsStep
        progress={progressWith({ subjects: { subjects: ['Will fail'], weakAreas: [] } })}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByText('We couldn’t save this step', {}, SAVE_TIMEOUT)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.queryByText(/strong where you’re weak/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Remove Will fail' })).toBeTruthy();
  });
});

/** Picks a language in the first (empty) select once the list has loaded. */
async function chooseLanguage(name: string) {
  const trigger = await waitFor(() => {
    const button = screen.getByRole('button', { name: /^Study language/ }) as HTMLButtonElement;
    if (button.disabled) throw new Error('languages still loading');
    return button;
  });
  fireEvent.click(trigger);
  fireEvent.click(await screen.findByRole('option', { name }));
}

describe('StudyStyleStep', () => {
  it('starts with nothing chosen and asks for each answer before saving', async () => {
    const saveStep = await spyOnSave();
    renderStep(<StudyStyleStep progress={progressWith({})} />);

    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: /^Study language/ }) as HTMLButtonElement).disabled,
      ).toBe(false),
    );
    expect(screen.getByText('Choose a language')).toBeTruthy();
    const checked = (screen.getAllByRole('radio') as HTMLInputElement[]).filter((r) => r.checked);
    expect(checked).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Add another language' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText('Choose the language you study in')).toBeTruthy();
    expect(screen.getByText('Choose how long you usually study for')).toBeTruthy();
    expect(screen.getByText('Choose the level of partner you prefer')).toBeTruthy();
    expect(saveStep).not.toHaveBeenCalled();

    await chooseLanguage('English');
    fireEvent.click(screen.getByRole('radio', { name: '90 min' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Anyone preparing for my exam' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() =>
      expect(saveStep).toHaveBeenCalledWith('study-style', {
        languages: ['en'],
        sessionMinutes: 90,
        partnerLevel: 'any',
      }),
    );
  });

  it('sets a custom session length from 5 to 180 minutes and saves it', async () => {
    const saveStep = await spyOnSave();
    renderStep(<StudyStyleStep progress={progressWith({})} />);
    await chooseLanguage('English');
    fireEvent.click(screen.getByRole('radio', { name: 'Similar level to me' }));

    fireEvent.click(screen.getByRole('radio', { name: 'Custom' }));
    const dialog = await screen.findByRole('dialog', { name: 'Custom session length' });
    expect((screen.getByRole('radio', { name: 'Custom' }) as HTMLInputElement).checked).toBe(true);
    const field = within(dialog).getByRole('textbox', {
      name: 'How long do you usually like to practise for?',
    });
    expect(within(dialog).getByText('Between 5 and 180 minutes.')).toBeTruthy();

    fireEvent.change(field, { target: { value: '200' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(within(dialog).getByText('Choose between 5 and 180 minutes.')).toBeTruthy();
    expect(field.getAttribute('aria-invalid')).toBe('true');

    fireEvent.change(field, { target: { value: '7a5' } });
    expect((field as HTMLInputElement).value).toBe('75');
    expect(within(dialog).queryByText('Choose between 5 and 180 minutes.')).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Custom: 75 minutes')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Change custom session length (75 minutes)' }),
    ).toBeTruthy();
    expect((screen.getByRole('radio', { name: 'Custom' }) as HTMLInputElement).checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() =>
      expect(saveStep).toHaveBeenCalledWith('study-style', {
        languages: ['en'],
        sessionMinutes: 75,
        partnerLevel: 'similar',
      }),
    );
  });

  it('goes back to the previous length when a first custom length is cancelled', async () => {
    renderStep(<StudyStyleStep progress={progressWith({})} />);
    fireEvent.click(screen.getByRole('radio', { name: '60 min' }));

    fireEvent.click(screen.getByRole('radio', { name: 'Custom' }));
    const dialog = await screen.findByRole('dialog', { name: 'Custom session length' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() =>
      expect((screen.getByRole('radio', { name: '60 min' }) as HTMLInputElement).checked).toBe(
        true,
      ),
    );
    expect(screen.queryByText(/^Custom:/)).toBeNull();
  });

  it('brings back a saved custom length, and Change opens it filled in', async () => {
    renderStep(
      <StudyStyleStep
        progress={progressWith({
          'study-style': { languages: ['en'], sessionMinutes: 120, partnerLevel: 'any' },
        })}
      />,
    );

    expect(await screen.findByText('Custom: 120 minutes')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Change custom session length/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Custom session length' });
    expect((within(dialog).getByRole('textbox') as HTMLInputElement).value).toBe('120');
  });

  it('adds up to three languages without repeats, and removes them', async () => {
    renderStep(<StudyStyleStep progress={progressWith({})} />);
    await chooseLanguage('English');
    const add = await screen.findByRole('button', { name: 'Add another language' });

    fireEvent.click(add);
    expect(screen.getByRole('button', { name: /Second language French/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add another language' }));
    expect(screen.getByRole('button', { name: /Third language Spanish/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add another language' })).toBeNull();

    // English is offered only in the first select.
    fireEvent.click(screen.getByRole('button', { name: /Second language French/ }));
    const list = await screen.findByRole('listbox');
    expect(within(list).queryByText('English')).toBeNull();
    expect(within(list).queryByText('Spanish')).toBeNull();
    fireEvent.keyDown(list, { key: 'Escape' });

    fireEvent.click(screen.getByRole('button', { name: 'Remove third language' }));
    const addAgain = screen.getByRole('button', { name: 'Add another language' });
    expect(document.activeElement).toBe(addAgain);
    expect(screen.queryByRole('button', { name: /Third language/ })).toBeNull();
  });
});
