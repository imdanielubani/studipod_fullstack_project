import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useStableVideoSrc } from '@/features/feed/components/reels/stable-video-src';

describe('A playing reel keeps its video link', () => {
  it('ignores a newly signed link until the one in use stops working', () => {
    const { result, rerender } = renderHook(({ src }) => useStableVideoSrc(src), {
      initialProps: { src: 'https://files/clip.mp4?signed=1' as string | undefined },
    });
    rerender({ src: 'https://files/clip.mp4?signed=2' });
    expect(result.current.src).toBe('https://files/clip.mp4?signed=1');

    let retried = false;
    act(() => {
      retried = result.current.retryWithLatest();
    });
    expect(retried).toBe(true);
    expect(result.current.src).toBe('https://files/clip.mp4?signed=2');
    // The newest link failing too is a real failure.
    expect(result.current.retryWithLatest()).toBe(false);
  });

  it('takes the link once it arrives', () => {
    const { result, rerender } = renderHook(({ src }) => useStableVideoSrc(src), {
      initialProps: { src: undefined as string | undefined },
    });
    rerender({ src: 'https://files/clip.mp4?signed=1' });
    expect(result.current.src).toBe('https://files/clip.mp4?signed=1');
  });
});
