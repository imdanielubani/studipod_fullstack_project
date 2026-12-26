import { act, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { HomeRoute } from '@/features/dashboard/components/home-route';
import { ExamDirectoryRoute } from '@/features/examinations/components/exam-routes';
import { replaceUrlInPlace, toRouteSearchParams } from '@/hooks/use-route-search-params';

const address = vi.hoisted(() => ({ pathname: '/home', search: '' }));
const mounts = vi.hoisted(() => ({ count: 0 }));

vi.mock('next/navigation', () => ({
  usePathname: () => address.pathname,
  useSearchParams: () => new URLSearchParams(address.search),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));

/** Stands in for a page: shows the props it got and counts fresh starts. */
function FakePage(props: Record<string, unknown>) {
  useEffect(() => {
    mounts.count += 1;
  }, []);
  return <p data-testid="page" data-props={JSON.stringify(props)} />;
}

vi.mock('@/features/dashboard/components/home-dashboard', () => ({ HomeDashboard: FakePage }));
vi.mock('@/features/examinations/components/directory/exam-directory', () => ({
  ExamDirectory: FakePage,
}));

function shownProps(): Record<string, unknown> {
  return JSON.parse(screen.getByTestId('page').getAttribute('data-props') ?? '{}');
}

afterEach(() => {
  address.pathname = '/home';
  address.search = '';
  mounts.count = 0;
});

describe('toRouteSearchParams', () => {
  it('keeps one value as a string and repeated values as a list', () => {
    expect(toRouteSearchParams(new URLSearchParams('q=x&tab=a&tab=b'))).toEqual({
      q: 'x',
      tab: ['a', 'b'],
    });
  });
});

describe('pages reading the address in the browser', () => {
  it('passes what the address asks for, and anything else falls back to the default', () => {
    address.search = 'tour=again';
    const { rerender } = render(<HomeRoute />);
    expect(shownProps().isTourReplay).toBe(true);

    address.search = 'tour=nonsense';
    rerender(<HomeRoute />);
    expect(shownProps().isTourReplay).toBe(false);
  });

  it('starts the page afresh when a navigation brings another value', () => {
    const { rerender } = render(<HomeRoute />);
    expect(mounts.count).toBe(1);

    address.search = 'tour=again';
    rerender(<HomeRoute />);

    expect(shownProps().isTourReplay).toBe(true);
    expect(mounts.count).toBe(2);
  });

  it('reads more than one parameter', () => {
    address.pathname = '/exams';
    address.search = 'q=frca&category=medicine&country=GB';
    render(<ExamDirectoryRoute />);

    expect(shownProps()).toEqual({
      params: { query: 'frca', category: 'medicine', country: 'GB' },
    });
  });

  it('keeps the page as it is when it writes its own state to the address', () => {
    address.pathname = '/exams';
    address.search = 'q=frca';
    const { rerender } = render(<ExamDirectoryRoute />);

    act(() => replaceUrlInPlace('/exams?q=frcs'));
    address.search = 'q=frcs';
    rerender(<ExamDirectoryRoute />);

    expect(shownProps().params).toMatchObject({ query: 'frca' });
    expect(mounts.count).toBe(1);
  });
});
