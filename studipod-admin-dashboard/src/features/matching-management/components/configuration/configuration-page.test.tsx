import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@tests/support/examination-management/test-utils';
import { ApiError } from '@/services/http/api-error';

import type * as ApiModule from '../../api';
import type { MatchingApi } from '../../api/contract';
import { createMockMatchingApi } from '@tests/fixtures/matching-management/mock-matching-api';
import { MatchingConfigurationPage } from './configuration-page';

let api: MatchingApi;
vi.mock('../../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadMatchingApi: () => Promise.resolve(api),
}));

const toast = vi.hoisted(() => ({
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));
vi.mock('@/components/ui/toast', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  notify: toast,
}));

// Page tests render the whole screen with the query cache; allow for a busy machine.
vi.setConfig({ testTimeout: 15_000 });

beforeEach(() => {
  api = createMockMatchingApi({ latencyMs: 0 });
  signInWith(['matching.view', 'matching.manage', 'users.view']);
  Object.values(toast).forEach((mock) => mock.mockReset());
});

const weightField = (label: string) => screen.getByRole('spinbutton', { name: `${label} weight` });

describe('MatchingConfigurationPage', () => {
  it('shows the saved rules with a balanced total', async () => {
    renderWithQueries(<MatchingConfigurationPage />);

    expect(await screen.findByRole('region', { name: 'Match score' })).toBeTruthy();
    expect(screen.getByText('Total 100%')).toBeTruthy();
    expect(weightField('Exam and format')).toHaveValue(25);
    expect(screen.getByRole('spinbutton', { name: 'Requests a week (Free)' })).toHaveValue(5);
    expect(screen.getByRole('region', { name: 'Who can appear' })).toBeTruthy();
    expect(screen.getByText('All changes saved. Using the default rules.')).toBeTruthy();
  });

  it('has no starting filters for Discover: it always opens with none', async () => {
    renderWithQueries(<MatchingConfigurationPage />);
    const discover = await screen.findByRole('region', { name: 'Discover' });

    expect(within(discover).getByRole('spinbutton', { name: 'Near means within' })).toHaveValue(2);
    expect(within(discover).getByRole('spinbutton', { name: 'Cards per page' })).toHaveValue(6);
    expect(within(discover).queryByText('Match my schedule')).toBeNull();
    expect(within(discover).queryByText('Start at My country')).toBeNull();
    expect(within(discover).queryByText('Timezone filter')).toBeNull();
    expect(within(discover).queryByRole('switch')).toBeNull();
  });

  it('keeps Reset to defaults inactive until a rule differs from the defaults', async () => {
    renderWithQueries(<MatchingConfigurationPage />);
    await screen.findByRole('region', { name: 'Match score' });
    const reset = screen.getByRole('button', { name: 'Reset to defaults' });
    expect(reset).toBeDisabled();

    fireEvent.change(weightField('Exam and format'), { target: { value: '30' } });
    expect(reset).toBeEnabled();
    fireEvent.click(reset);
    expect(weightField('Exam and format')).toHaveValue(25);
    expect(reset).toBeDisabled();
  });

  it('weighs exam based factors only, with no profession weight', async () => {
    renderWithQueries(<MatchingConfigurationPage />);
    await screen.findByRole('region', { name: 'Match score' });

    for (const label of ['Exam and format', 'Availability', 'Subjects', 'Weak areas', 'Timezone']) {
      expect(screen.getByRole('spinbutton', { name: `${label} weight` })).toBeTruthy();
    }
    expect(screen.queryByRole('spinbutton', { name: /profession/i })).toBeNull();
    expect(screen.queryByRole('slider', { name: /profession/i })).toBeNull();
    expect(screen.getByText('Total 100%')).toBeTruthy();
  });

  it('flags weights that don’t add up and refuses to save them', async () => {
    renderWithQueries(<MatchingConfigurationPage />);
    await screen.findByRole('region', { name: 'Match score' });

    fireEvent.change(weightField('Exam and format'), { target: { value: '35' } });

    expect(screen.getByText('Total 110%')).toBeTruthy();
    expect(screen.getByText('The weights add up to 110%. Make them add up to 100%.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(toast.warning).toHaveBeenCalledWith({ title: 'Check the highlighted settings' });
  });

  it('saves valid changes and shows who made them', async () => {
    renderWithQueries(<MatchingConfigurationPage />);
    await screen.findByRole('region', { name: 'Match score' });

    fireEvent.change(weightField('Exam and format'), { target: { value: '30' } });
    fireEvent.change(weightField('Timezone'), { target: { value: '5' } });
    expect(screen.getByText('You have unsaved changes.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Matching rules saved' }),
      ),
    );
    expect(
      await screen.findByText(/All changes saved\. Last changed by Daniel Ubani/),
    ).toBeTruthy();
    expect((await api.getSettings()).settings.weights.exam).toBe(30);
  });

  it('shows the backend’s field problems after a refused save', async () => {
    api = {
      ...api,
      saveSettings: () =>
        Promise.reject(
          new ApiError({
            status: 400,
            code: 'VALIDATION_FAILED',
            message: 'Invalid',
            fieldErrors: [{ field: 'pageSize', issue: 'range' }],
          }),
        ),
    };
    renderWithQueries(<MatchingConfigurationPage />);
    await screen.findByRole('region', { name: 'Match score' });

    fireEvent.change(screen.getByRole('spinbutton', { name: 'Cards per page' }), {
      target: { value: '12' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('This value is out of range.')).toBeTruthy();
    expect(toast.error).toHaveBeenCalled();
  });

  it('is read only without matching.manage', async () => {
    signInWith(['matching.view']);
    renderWithQueries(<MatchingConfigurationPage />);

    expect(await screen.findByText('You can view these rules')).toBeTruthy();
    expect(weightField('Exam and format')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });

  it('asks for access without matching.view', () => {
    signInWith([]);
    renderWithQueries(<MatchingConfigurationPage />);
    expect(screen.getByText('You don’t have access to this page')).toBeTruthy();
  });

  it('checks two candidates and explains who can’t see whom', async () => {
    renderWithQueries(<MatchingConfigurationPage />);
    const checker = await screen.findByRole('region', { name: 'Match checker' });

    fireEvent.change(within(checker).getByLabelText('First candidate'), {
      target: { value: 'Sarah' },
    });
    fireEvent.click(await within(checker).findByRole('button', { name: /Sarah Okafor/ }));
    fireEvent.change(within(checker).getByLabelText('Second candidate'), {
      target: { value: 'Grace' },
    });
    fireEvent.click(await within(checker).findByRole('button', { name: /Grace Adeyemi/ }));
    fireEvent.click(within(checker).getByRole('button', { name: 'Check match' }));

    expect(await within(checker).findByText('Sarah doesn’t see Grace in Discover')).toBeTruthy();
    expect(within(checker).getByText('Grace chose invite only')).toBeTruthy();
    expect(within(checker).getByText('Grace sees Sarah in Discover')).toBeTruthy();
    expect(within(checker).getByRole('list', { name: 'Score by factor' })).toBeTruthy();
    expect(within(checker).getByText('Uses the saved rules.')).toBeTruthy();
  });
});
