import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ClockFormatBoundary } from '@/features/settings/components/clock-format-boundary';
import { LanguageSettings } from '@/features/settings/components/sections/language-settings';
import { COOKIE_CHOICES_KEY } from '@/features/settings/lib/cookie-choices';
import { useSettingsStore } from '@/features/settings/lib/settings-store';
import { messages } from '@/i18n/messages';
import {
  formatClock,
  formatClockAt,
  formatClockMinutes,
  getClockFormat,
} from '@/lib/utilities/clock';
import { CLOCK_FORMAT_KEY } from '@/lib/utilities/clock-preference';

vi.mock('@/components/ui/toast', () => ({
  notify: { success: vi.fn(), dismiss: vi.fn() },
}));

/** Somewhere else in the app that shows a time. */
function Elsewhere() {
  return <p data-testid="elsewhere">{formatClock('19:00')}</p>;
}

function renderApp(queryClient = new QueryClient()) {
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        <ClockFormatBoundary>
          <LanguageSettings />
          <Elsewhere />
        </ClockFormatBoundary>
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  useSettingsStore.getState().reset();
});

afterEach(() => {
  window.localStorage.clear();
  useSettingsStore.getState().reset();
});

describe('24-hour times', () => {
  it('writes times as 24-hour when asked, padded, with midnight as 00:00', () => {
    expect(formatClock('19:00', '24h')).toBe('19:00');
    expect(formatClock('9:05', '24h')).toBe('09:05');
    expect(formatClock('24:00', '24h')).toBe('00:00');
    expect(formatClockMinutes(1140, '24h')).toBe('19:00');
    expect(formatClockAt(new Date(Date.UTC(2026, 11, 14, 18, 0)), 'UTC', '24h')).toBe('18:00');
    expect(formatClock('soon', '24h')).toBe('soon');
  });

  it('is 12-hour with AM and PM until someone chooses otherwise', () => {
    expect(getClockFormat()).toBe('12h');
    expect(useSettingsStore.getState().language.timeFormat).toBe('12h');
    expect(formatClock('19:00')).toBe('7:00 PM');
  });
});

describe('choosing the time format in Language & region', () => {
  it('switches every time shown, remembers it in this browser and keeps focus on it', async () => {
    renderApp();
    const twelve = screen.getByRole('radio', { name: '12-hour (7:00 PM)' });
    expect((twelve as HTMLInputElement).checked).toBe(true);
    expect(screen.getByTestId('elsewhere').textContent).toBe('7:00 PM');

    fireEvent.click(screen.getByRole('radio', { name: '24-hour (19:00)' }));

    expect(screen.getByTestId('elsewhere').textContent).toBe('19:00');
    expect(window.localStorage.getItem(CLOCK_FORMAT_KEY)).toBe('24h');
    const twentyFour = screen.getByRole('radio', { name: '24-hour (19:00)' });
    expect((twentyFour as HTMLInputElement).checked).toBe(true);
    await waitFor(() => expect(document.activeElement).toBe(twentyFour));

    fireEvent.click(screen.getByRole('radio', { name: '12-hour (7:00 PM)' }));
    expect(screen.getByTestId('elsewhere').textContent).toBe('7:00 PM');
    expect(window.localStorage.getItem(CLOCK_FORMAT_KEY)).toBe('12h');
  });

  it('fetches data again after a change, so times worked out from it follow too', () => {
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    renderApp(queryClient);
    expect(invalidate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('radio', { name: '24-hour (19:00)' }));
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  it('uses the choice saved in this browser when the app opens', async () => {
    window.localStorage.setItem(CLOCK_FORMAT_KEY, '24h');
    renderApp();
    await waitFor(() => expect(screen.getByTestId('elsewhere').textContent).toBe('19:00'));
    expect(
      (screen.getByRole('radio', { name: '24-hour (19:00)' }) as HTMLInputElement).checked,
    ).toBe(true);
  });

  it('ignores a broken saved value', () => {
    window.localStorage.setItem(CLOCK_FORMAT_KEY, 'twelve');
    renderApp();
    expect(screen.getByTestId('elsewhere').textContent).toBe('7:00 PM');
  });

  it('only remembers it while preference cookies are allowed', () => {
    window.localStorage.setItem(
      COOKIE_CHOICES_KEY,
      JSON.stringify({ analytics: false, preferences: false }),
    );
    window.localStorage.setItem(CLOCK_FORMAT_KEY, '24h');
    renderApp();
    // Saved before preferences were turned off: not used.
    expect(screen.getByTestId('elsewhere').textContent).toBe('7:00 PM');

    fireEvent.click(screen.getByRole('radio', { name: '24-hour (19:00)' }));
    // Applies for this visit, but isn't kept.
    expect(screen.getByTestId('elsewhere').textContent).toBe('19:00');
    expect(window.localStorage.getItem(CLOCK_FORMAT_KEY)).toBeNull();
  });

  it('forgets the saved choice when preference cookies are turned off, and keeps it again when on', () => {
    renderApp();
    fireEvent.click(screen.getByRole('radio', { name: '24-hour (19:00)' }));
    expect(window.localStorage.getItem(CLOCK_FORMAT_KEY)).toBe('24h');

    act(() => useSettingsStore.getState().update('cookies', { preferences: false }));
    expect(window.localStorage.getItem(CLOCK_FORMAT_KEY)).toBeNull();

    act(() => useSettingsStore.getState().update('cookies', { preferences: true }));
    expect(window.localStorage.getItem(CLOCK_FORMAT_KEY)).toBe('24h');
  });
});
