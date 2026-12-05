import { fireEvent, render, screen } from '@testing-library/react';
import Link from 'next/link';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { HomeIntro } from '@/features/dashboard/components/intro/home-intro';
import { messages } from '@/i18n/messages';

const SEEN_KEY = 'studipod.intro-seen';

function renderIntro(props: { isForced?: boolean; isNewCandidate?: boolean } = {}) {
  return render(
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      <nav>
        <Link href="/partners">Find partners</Link>
        <Link href="/sessions">Sessions</Link>
        <Link href="/messages">Messages</Link>
      </nav>
      <HomeIntro
        isForced={props.isForced ?? false}
        isNewCandidate={props.isNewCandidate ?? true}
        firstName="Daniel"
        exam="Final FRCA"
      />
    </NextIntlClientProvider>,
  );
}

const welcomeTitle = () => screen.queryByRole('heading', { name: 'Welcome to StudiPod, Daniel' });

describe('Home new-candidate intro', () => {
  beforeEach(() => window.localStorage.removeItem(SEEN_KEY));
  afterEach(() => window.localStorage.removeItem(SEEN_KEY));

  it('welcomes a new candidate on their first visit and remembers a skip', () => {
    renderIntro();
    expect(welcomeTitle()).toBeTruthy();
    expect(screen.getByText(/prepare for Final FRCA/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }));

    expect(window.localStorage.getItem(SEEN_KEY)).toBe('1');
  });

  it('does not show again once seen, or for a candidate who is not new', () => {
    window.localStorage.setItem(SEEN_KEY, '1');
    const { unmount } = renderIntro();
    expect(welcomeTitle()).toBeNull();
    unmount();

    window.localStorage.removeItem(SEEN_KEY);
    renderIntro({ isNewCandidate: false });
    expect(welcomeTitle()).toBeNull();
  });

  it('always shows in the intro preview', () => {
    window.localStorage.setItem(SEEN_KEY, '1');
    renderIntro({ isForced: true, isNewCandidate: false });
    expect(welcomeTitle()).toBeTruthy();
  });

  it('walks the three-step tour with Back and Done', () => {
    renderIntro();
    fireEvent.click(screen.getByRole('button', { name: 'Take a quick tour' }));

    expect(screen.getByText('Step 1 of 3')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Find a study partner' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Book practice sessions' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('Step 1 of 3')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('heading', { name: 'Message your partners' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Skip tour' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('heading', { name: 'Message your partners' })).toBeNull();
    expect(window.localStorage.getItem(SEEN_KEY)).toBe('1');
  });

  it('Skip tour ends the tour and remembers it', () => {
    renderIntro();
    fireEvent.click(screen.getByRole('button', { name: 'Take a quick tour' }));
    fireEvent.click(screen.getByRole('button', { name: 'Skip tour' }));

    expect(screen.queryByText('Step 1 of 3')).toBeNull();
    expect(window.localStorage.getItem(SEEN_KEY)).toBe('1');
  });
});
