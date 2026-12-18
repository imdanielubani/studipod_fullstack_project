import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { useVisibleArea, visibleAreaStyle } from '@/hooks/use-visual-viewport';

type Listener = () => void;

/** A stand-in for the browser's visual viewport that a test can "open the keyboard" on. */
function fakeViewport(height: number, offsetTop = 0) {
  const listeners = new Set<Listener>();
  const viewport = {
    height,
    offsetTop,
    addEventListener: (_: string, listener: Listener) => listeners.add(listener),
    removeEventListener: (_: string, listener: Listener) => listeners.delete(listener),
  };
  Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
  return {
    resize(nextHeight: number, nextTop = 0) {
      viewport.height = nextHeight;
      viewport.offsetTop = nextTop;
      act(() => listeners.forEach((listener) => listener()));
    },
    listenerCount: () => listeners.size,
  };
}

afterEach(() => {
  Object.defineProperty(window, 'visualViewport', { value: undefined, configurable: true });
});

describe('useVisibleArea', () => {
  it('is null until the keyboard covers part of the screen, then follows it', () => {
    const viewport = fakeViewport(window.innerHeight);
    const { result } = renderHook(() => useVisibleArea());
    expect(result.current).toBeNull();

    viewport.resize(window.innerHeight - 300, 40);
    expect(result.current).toEqual({ top: 40, height: window.innerHeight - 300 });
    expect(visibleAreaStyle(result.current)).toEqual({
      height: window.innerHeight - 300,
      transform: 'translateY(40px)',
    });

    viewport.resize(window.innerHeight);
    expect(result.current).toBeNull();
    expect(visibleAreaStyle(result.current)).toBeUndefined();
  });

  it('ignores small changes such as a browser toolbar hiding', () => {
    const viewport = fakeViewport(window.innerHeight);
    const { result } = renderHook(() => useVisibleArea());
    viewport.resize(window.innerHeight - 40);
    expect(result.current).toBeNull();
  });

  it('stops listening when switched off or unmounted', () => {
    const viewport = fakeViewport(window.innerHeight - 300);
    const { result, rerender, unmount } = renderHook(({ on }) => useVisibleArea(on), {
      initialProps: { on: true },
    });
    expect(result.current).not.toBeNull();
    rerender({ on: false });
    expect(result.current).toBeNull();
    expect(viewport.listenerCount()).toBe(0);
    rerender({ on: true });
    unmount();
    expect(viewport.listenerCount()).toBe(0);
  });
});
