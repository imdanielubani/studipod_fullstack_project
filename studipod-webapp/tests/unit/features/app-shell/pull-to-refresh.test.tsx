import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PullToRefresh } from '@/features/app-shell/components/pull-to-refresh';
import { TopBar } from '@/features/app-shell/components/top-bar';
import {
  isPullBlocked,
  PULL_MAX,
  PULL_TRIGGER,
  pullDistance,
} from '@/features/app-shell/lib/pull-to-refresh';
import type { ShellData } from '@/features/app-shell/lib/shell-data';
import type * as PullModule from '@/features/app-shell/lib/pull-to-refresh';
import { messages } from '@/i18n/messages';

import { SAMPLE_SHELL_DATA } from '../../../support/fixtures/shell-data';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/home',
}));

const reloadApp = vi.fn();
vi.mock('@/features/app-shell/lib/pull-to-refresh', async (importOriginal) => ({
  ...(await importOriginal<typeof PullModule>()),
  reloadApp: () => reloadApp(),
}));

function renderPage(page: React.ReactNode) {
  return render(
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      {page}
      <PullToRefresh />
    </NextIntlClientProvider>,
  );
}

/** A finger dragged from (x, y) by (dx, dy) on `element`, then lifted. */
function drag(element: Element, dy: number, dx = 0) {
  fireEvent.touchStart(element, { touches: [{ clientX: 100, clientY: 100 }] });
  fireEvent.touchMove(element, { touches: [{ clientX: 100 + dx / 2, clientY: 100 + dy / 2 }] });
  fireEvent.touchMove(element, { touches: [{ clientX: 100 + dx, clientY: 100 + dy }] });
  fireEvent.touchEnd(element, { touches: [] });
}

beforeEach(() => {
  reloadApp.mockClear();
});

afterEach(() => {
  document.documentElement.scrollTop = 0;
});

describe('pullDistance', () => {
  it('moves the badge half as far as the finger, up to the limit', () => {
    expect(pullDistance(-20)).toBe(0);
    expect(pullDistance(60)).toBe(30);
    expect(pullDistance(1000)).toBe(PULL_MAX);
  });
});

describe('isPullBlocked', () => {
  it('leaves popups and fields to their own gestures', () => {
    render(
      <div>
        <div role="dialog">
          <p>In a popup</p>
        </div>
        <input aria-label="Name" />
        <p>On the page</p>
      </div>,
    );
    expect(isPullBlocked(screen.getByText('In a popup'))).toBe(true);
    expect(isPullBlocked(screen.getByRole('textbox'))).toBe(true);
    expect(isPullBlocked(screen.getByText('On the page'))).toBe(false);
  });
});

describe('PullToRefresh', () => {
  it('reloads the app when pulled far enough from the top of the page', async () => {
    renderPage(<main id="main">Home</main>);
    drag(screen.getByText('Home'), PULL_TRIGGER * 2 + 20);
    await waitFor(() => expect(reloadApp).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('status').textContent).toBe('Refreshing…');
  });

  it('slides back without reloading when let go too early', async () => {
    renderPage(<main id="main">Home</main>);
    drag(screen.getByText('Home'), PULL_TRIGGER);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(reloadApp).not.toHaveBeenCalled();
  });

  it('never pulls while the page is scrolled down, sideways, upwards or inside a popup', async () => {
    renderPage(
      <main id="main">
        <p>Home</p>
        <div role="dialog">Sheet</div>
      </main>,
    );
    drag(screen.getByText('Home'), 300, 400);
    drag(screen.getByText('Home'), -300);
    drag(screen.getByText('Sheet'), 300);
    document.documentElement.scrollTop = 200;
    drag(screen.getByText('Home'), 300);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(reloadApp).not.toHaveBeenCalled();
  });
});

describe('TopBar Refresh', () => {
  it('reloads the app from the top bar on tablets, laptops and desktops', async () => {
    const data: ShellData = {
      ...SAMPLE_SHELL_DATA,
      user: { name: 'Daniel Ubani', email: 'daniel@example.com', initials: 'DU' },
    };
    render(
      <QueryClientProvider client={new QueryClient()}>
        <NextIntlClientProvider locale="en-GB" messages={messages}>
          <TopBar data={data} onOpenSearch={vi.fn()} onLogOut={vi.fn()} />
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(reloadApp).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: 'Refreshing…' })).toHaveProperty('disabled', true);
  });
});
