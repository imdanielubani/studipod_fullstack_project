import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { OnboardingProgress } from '@/features/onboarding/api';
import * as api from '@/features/onboarding/api';
import { matchesCountry } from '@/features/onboarding/components/location/location-data';
import {
  formatGmtOffset,
  formatZoneTime,
} from '@/features/onboarding/components/location/zone-time';
import { LocationStep } from '@/features/onboarding/steps/location-step';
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
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), push }) }));

const success = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: { success: (...args: unknown[]) => success(...args) },
}));

function progressWith(answers: OnboardingProgress['answers'] = {}): OnboardingProgress {
  return {
    currentStep: 'location',
    completedSteps: ['welcome'],
    summaries: {},
    completion: 0,
    answers,
    isFinished: false,
    hasPhoto: false,
  };
}

function renderStep(progress = progressWith()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        <LocationStep progress={progress} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

async function spySave() {
  const real = await api.loadOnboardingApi();
  return vi.spyOn(real, 'saveStep');
}

async function chooseRegion(name: string) {
  const trigger = await waitFor(() => {
    const button = document.getElementById(
      screen.getByText(/^(Region|State)$/).id.replace(/-label$/, ''),
    );
    if (!button || (button as HTMLButtonElement).disabled) throw new Error('not ready');
    return button;
  });
  fireEvent.click(trigger);
  fireEvent.click(await screen.findByRole('option', { name: new RegExp(`^${name}`) }));
}

beforeEach(() => {
  push.mockClear();
  success.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function countryGroup() {
  return screen.getByRole('radiogroup', { name: 'Country' });
}

function isChosen(name: string): boolean {
  return (within(countryGroup()).getByRole('radio', { name }) as HTMLInputElement).checked;
}

describe('LocationStep', () => {
  it('starts with the nine default countries as one required choice, none chosen', () => {
    renderStep();

    expect(screen.getByRole('heading', { name: 'Where are you based?' })).toBeTruthy();
    expect(screen.getByText('Required')).toBeTruthy();
    const tiles = within(countryGroup()).getAllByRole('radio') as HTMLInputElement[];
    expect(tiles).toHaveLength(9);
    expect(tiles.some((tile) => tile.checked)).toBe(false);
    expect(screen.getByRole('button', { name: 'Other country' })).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.getByText('Set automatically from your region')).toBeTruthy();
    expect(screen.getByText('Choose a country first')).toBeTruthy();
  });

  it('asks for a country first', () => {
    renderStep();

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(screen.getByText('Choose your country to continue')).toBeTruthy();
  });

  it('asks for a region and focuses it', async () => {
    renderStep();
    fireEvent.click(within(countryGroup()).getByRole('radio', { name: 'United Kingdom' }));
    await screen.findByText('Choose your region');

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByText('Choose your region to set your timezone')).toBeTruthy();
  });

  it('sets the timezone from the region and saves the one country', async () => {
    const saveStep = await spySave();
    renderStep();

    fireEvent.click(within(countryGroup()).getByRole('radio', { name: 'United Kingdom' }));
    await chooseRegion('London');

    expect(await screen.findByText(/^Europe\/London · GMT/)).toBeTruthy();
    expect(screen.getByText('Auto')).toBeTruthy();
    expect(
      screen.getByText(
        /^Set from London · now \d{1,2}:\d\d [AP]M\. Updates for daylight saving\.$/,
      ),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() =>
      expect(saveStep).toHaveBeenCalledWith('location', {
        countries: ['GB'],
        homeCountry: 'GB',
        regionId: 'london',
        timezone: 'Europe/London',
      }),
    );
  });

  it('switches country with a tile, and the region follows it', async () => {
    const saveStep = await spySave();
    renderStep();

    fireEvent.click(within(countryGroup()).getByRole('radio', { name: 'United States' }));
    expect(isChosen('United States')).toBe(true);
    expect(isChosen('United Kingdom')).toBe(false);
    expect(await screen.findByText('State')).toBeTruthy();
    await chooseRegion('Florida');

    expect(
      await screen.findByText('Florida has two timezones. Pick the one you live in.'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /Central time \(Panhandle\)/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() =>
      expect(saveStep).toHaveBeenCalledWith('location', {
        countries: ['US'],
        homeCountry: 'US',
        regionId: 'florida',
        timezone: 'America/Chicago',
      }),
    );
  });

  it('chooses another country through search; it joins the tiles, chosen', async () => {
    renderStep();

    fireEvent.click(screen.getByRole('button', { name: 'Other country' }));
    const dialog = await screen.findByRole('dialog', { name: 'Choose your country' });
    expect(within(dialog).getByText('Pick the country you live in.')).toBeTruthy();
    const search = await within(dialog).findByRole('searchbox', { name: 'Search 195 countries' });

    fireEvent.change(search, { target: { value: 'Englnd' } });
    expect(await within(dialog).findByText('No countries match “Englnd”')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Clear search' }));

    fireEvent.change(search, { target: { value: 'Gha' } });
    expect(within(dialog).getByText('1 result')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Ghana' }));
    expect((within(dialog).getByRole('radio', { name: 'Ghana' }) as HTMLInputElement).checked).toBe(
      true,
    );
    expect(within(dialog).queryByText(/selected/)).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Done' }));

    const tiles = within(countryGroup()).getAllByRole('radio');
    expect(tiles).toHaveLength(10);
    expect(isChosen('Ghana')).toBe(true);
    expect(success).toHaveBeenCalledWith({
      id: 'location-country-set',
      title: 'Country set to Ghana',
      dismissLabel: 'Close',
    });
    expect(await screen.findByText('Choose your region')).toBeTruthy();
  });

  it('keeps the country when the picker is cancelled', async () => {
    renderStep();
    fireEvent.click(within(countryGroup()).getByRole('radio', { name: 'United Kingdom' }));

    fireEvent.click(screen.getByRole('button', { name: 'Other country' }));
    const dialog = await screen.findByRole('dialog', { name: 'Choose your country' });
    await within(dialog).findByText('Selected');
    fireEvent.click(within(dialog).getAllByRole('radio', { name: 'Ireland' })[0]!);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect(isChosen('United Kingdom')).toBe(true);
    expect(isChosen('Ireland')).toBe(false);
    expect(success).not.toHaveBeenCalled();
  });

  it('brings back a saved country from search, with short copy and a full-screen picker on phones', async () => {
    (globalThis as { __mediaMatches?: boolean }).__mediaMatches = false;
    renderStep(
      progressWith({
        location: {
          countries: ['GH'],
          homeCountry: 'GH',
          regionId: 'greater-accra',
          timezone: 'Africa/Accra',
        },
      }),
    );

    expect(within(countryGroup()).getAllByRole('radio')).toHaveLength(10);
    expect(isChosen('Ghana')).toBe(true);
    expect(await screen.findByText(/^Africa\/Accra · GMT\+0$/)).toBeTruthy();
    expect(screen.getByText(/^Set from Greater Accra · now \d{1,2}:\d\d [AP]M\.$/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Other country' }));
    const dialog = await screen.findByRole('dialog', { name: 'Choose your country' });
    expect(within(dialog).queryByRole('button', { name: 'Cancel' })).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Back' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Choose your country' })).toBeNull(),
    );
  });
});

describe('country search', () => {
  it('matches the start of the name or of a word in it', () => {
    expect(matchesCountry('Ghana', 'gha')).toBe(true);
    expect(matchesCountry('Afghanistan', 'gha')).toBe(false);
    expect(matchesCountry('United Kingdom', 'kingdom')).toBe(true);
    expect(matchesCountry('United Kingdom', 'united k')).toBe(true);
    expect(matchesCountry('Côte d’Ivoire', 'ivoire')).toBe(true);
    expect(matchesCountry('Guinea-Bissau', 'bissau')).toBe(true);
  });
});

describe('zone time', () => {
  it('formats the GMT offset with a true minus sign', () => {
    const january = Date.UTC(2027, 0, 15, 12, 0);
    expect(formatGmtOffset('Europe/London', january)).toBe('GMT+0');
    expect(formatGmtOffset('America/New_York', january)).toBe('GMT−5');
    expect(formatGmtOffset('Asia/Kolkata', january)).toBe('GMT+5:30');
    expect(formatZoneTime('America/Chicago', january)).toBe('6:00 AM');
    expect(formatZoneTime('Asia/Kolkata', january)).toBe('5:30 PM');
    expect(formatZoneTime('Not/AZone', january)).toBe('');
  });
});
