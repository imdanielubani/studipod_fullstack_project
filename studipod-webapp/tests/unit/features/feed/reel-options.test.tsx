import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import { ReelOptions } from '@/features/feed/components/reels/reel-options';
import { DISCOVER_REELS } from '../../../support/fixtures/feed/sample-feed';
import { messages } from '@/i18n/messages';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/feed/reels',
  useSearchParams: () => new URLSearchParams(),
}));

const PRIYA_REEL = DISCOVER_REELS[0]!;

describe('ReelOptions', () => {
  it('offers Report, Not interested, Copy link and Cancel on someone else’s reel', () => {
    render(
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        <ReelOptions reel={PRIYA_REEL} onClose={vi.fn()} />
      </NextIntlClientProvider>,
    );
    const labels = screen.getAllByRole('button').map((button) => button.textContent);
    expect(labels).toEqual(['Report reel', 'Not interested', 'Copy link', 'Cancel']);
  });
});
