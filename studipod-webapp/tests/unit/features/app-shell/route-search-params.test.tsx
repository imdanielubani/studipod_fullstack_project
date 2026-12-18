import { act, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { HomeRoute } from '@/features/dashboard/components/home-route';
import { SuggestedRoute } from '@/features/feed/components/feed-routes';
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
vi.mock('@/features/feed/components/people/suggested-page', () => ({ SuggestedForYou: FakePage }));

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
  it('passes the parsed preview, and a bad one falls back to the default', () => {
    address.search = 'preview=soon';
    const { rerender } = render(<HomeRoute />);
    expect(shownProps().preview).toBe('soon');

    address.search = 'preview=nonsense';
    rerender(<HomeRoute />);
    expect(shownProps().preview).toBe('default');
  });

  it('starts the page afresh when a navigation brings another preview', () => {
    address.search = 'preview=soon';
    const { rerender } = render(<HomeRoute />);
    expect(mounts.count).toBe(1);

    address.search = 'preview=new';
    rerender(<HomeRoute />);

    expect(shownProps().preview).toBe('new');
    expect(mounts.count).toBe(2);
  });

  it('reads more than one parameter', () => {
    address.pathname = '/feed/suggested';
    address.search = 'from=partners&preview=empty';
    render(<SuggestedRoute />);

    expect(shownProps()).toEqual({ preview: 'empty', filter: 'partners' });
  });

  it('keeps the page as it is when it writes its own state to the address', () => {
    address.search = 'preview=soon';
    const { rerender } = render(<HomeRoute />);

    act(() => replaceUrlInPlace('/home?preview=new'));
    address.search = 'preview=new';
    rerender(<HomeRoute />);

    expect(shownProps().preview).toBe('soon');
    expect(mounts.count).toBe(1);
  });
});
