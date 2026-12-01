import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { OnboardingProgress } from '@/features/onboarding/api';
import * as api from '@/features/onboarding/api';
import {
  formatGmtOffset,
  formatZoneTime,
} from '@/features/onboarding/components/location/zone-time';
import { LocationStep } from '@/features/onboarding/steps/location-step';
import { messages } from '@/i18n/messages';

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
  vi.stubEnv('NEXT_PUBLIC_AUTH_MOCK', 'true');
  push.mockClear();
  success.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('LocationStep', () => {
  it('starts with the nine default countries and the United Kingdom chosen', async () => {
    renderStep();

    expect(screen.getByRole('heading', { name: 'Where are you based?' })).toBeTruthy();
    const group = screen.getByRole('group', { name: 'Countries' });
    expect(within(group).getAllByRole('checkbox')).toHaveLength(9);
    expect(
      (within(group).getByRole('checkbox', { name: 'United Kingdom' }) as HTMLInputElement).checked,
    ).toBe(true);
    expect(screen.getByText('1 selected')).toBeTruthy();
    expect(screen.getByText('Set automatically from your region')).toBeTruthy();
    expect(await screen.findByText('Choose your region')).toBeTruthy();
  });

  it('asks for a country, then a region, and focuses the first invalid control', async () => {
    renderStep();

    fireEvent.click(screen.getByRole('checkbox', { name: 'United Kingdom' }));
    expect(screen.getByText('None selected')).toBeTruthy();
    expect(screen.getByText('Choose a country first')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(screen.getByText('Choose at least one country to continue')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('checkbox', { name: 'United Kingdom' }));

    fireEvent.click(screen.getByRole('checkbox', { name: 'United Kingdom' }));
    expect(screen.queryByText('Choose at least one country to continue')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Choose your region to set your timezone')).toBeTruthy();
  });

  it('sets the timezone from the region and saves the answer', async () => {
    const saveStep = await spySave();
    renderStep();

    await chooseRegion('London');

    expect(await screen.findByText(/^Europe\/London · GMT/)).toBeTruthy();
    expect(screen.getByText('Auto')).toBeTruthy();
    expect(
      screen.getByText(/^Set from London · now \d\d:\d\d\. Updates for daylight saving\.$/),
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

  it('asks which country is home when there are two, and follows it for the region', async () => {
    const saveStep = await spySave();
    renderStep();

    fireEvent.click(screen.getByRole('checkbox', { name: 'United States' }));
    expect(screen.getByText('You’ll see exams from UK and US.')).toBeTruthy();
    const home = screen.getByRole('group', { name: 'Which country do you live in?' });
    expect(
      (within(home).getByRole('radio', { name: /United Kingdom/ }) as HTMLInputElement).checked,
    ).toBe(true);

    fireEvent.click(within(home).getByRole('radio', { name: /United States/ }));
    expect(await screen.findByText('State')).toBeTruthy();
    await chooseRegion('Florida');

    expect(
      await screen.findByText('Florida has two timezones — pick the one you live in.'),
    ).toBeTruthy();
    const central = screen.getByRole('radio', { name: /Central time \(Panhandle\)/ });
    fireEvent.click(central);

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() =>
      expect(saveStep).toHaveBeenCalledWith('location', {
        countries: ['GB', 'US'],
        homeCountry: 'US',
        regionId: 'florida',
        timezone: 'America/Chicago',
      }),
    );
  });

  it('adds a country through search as a new tile and confirms it', async () => {
    renderStep();

    fireEvent.click(screen.getByRole('button', { name: 'Select countries' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add countries' });
    const search = await within(dialog).findByRole('searchbox', { name: 'Search 195 countries' });

    fireEvent.change(search, { target: { value: 'Englnd' } });
    expect(await within(dialog).findByText('No countries match “Englnd”')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Clear search' }));

    fireEvent.change(search, { target: { value: 'ghana' } });
    expect(within(dialog).getByText('1 result')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Ghana' }));
    expect(within(dialog).getByRole('button', { name: 'Remove Ghana' })).toBeTruthy();
    expect(within(dialog).getByText('2 selected')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Done' }));

    const group = screen.getByRole('group', { name: 'Countries' });
    const tiles = within(group).getAllByRole('checkbox');
    expect(tiles).toHaveLength(10);
    expect((tiles[9] as HTMLInputElement).checked).toBe(true);
    expect(success).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Ghana added',
        description: 'You’ll also see exams and partners from Ghana.',
      }),
    );
  });

  it('discards ticks when the picker is cancelled', async () => {
    renderStep();

    fireEvent.click(screen.getByRole('button', { name: 'Select countries' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add countries' });
    await within(dialog).findByText('Selected');
    fireEvent.click(within(dialog).getAllByRole('checkbox', { name: 'Ireland' })[0]!);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect((screen.getByRole('checkbox', { name: 'Ireland' }) as HTMLInputElement).checked).toBe(
      false,
    );
    expect(success).not.toHaveBeenCalled();
  });

  it('uses short labels and a full-screen picker on phones', async () => {
    (globalThis as { __mediaMatches?: boolean }).__mediaMatches = false;
    renderStep(
      progressWith({
        location: {
          countries: ['GB', 'GH'],
          homeCountry: 'GH',
          regionId: 'greater-accra',
          timezone: 'Africa/Accra',
        },
      }),
    );

    const tiles = within(screen.getByRole('group', { name: 'Countries' })).getAllByRole('checkbox');
    expect(tiles).toHaveLength(10);
    expect(await screen.findByText(/^Africa\/Accra · GMT\+0$/)).toBeTruthy();
    expect(screen.getByText(/^Set from Greater Accra · now \d\d:\d\d\.$/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Select countries' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add countries' });
    expect(within(dialog).queryByRole('button', { name: 'Cancel' })).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add countries' })).toBeNull());
  });
});

describe('zone time', () => {
  it('formats the GMT offset with a true minus sign', () => {
    const january = Date.UTC(2027, 0, 15, 12, 0);
    expect(formatGmtOffset('Europe/London', january)).toBe('GMT+0');
    expect(formatGmtOffset('America/New_York', january)).toBe('GMT−5');
    expect(formatGmtOffset('Asia/Kolkata', january)).toBe('GMT+5:30');
    expect(formatZoneTime('America/Chicago', january)).toBe('06:00');
  });
});
