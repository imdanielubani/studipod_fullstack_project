import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  STORY_RING_GLOW,
  STORY_RING_GLOW_CHILD,
  STORY_RING_SEEN,
  STORY_RING_UNSEEN,
  StoryRing,
} from '@/features/feed/components/stories/story-ring';

function ringOf(state: 'unseen' | 'seen' | 'none') {
  const { container } = render(
    <StoryRing state={state}>
      <span>photo</span>
    </StoryRing>,
  );
  const ring = container.querySelector<HTMLElement>('[data-story-ring]');
  if (!ring) throw new Error('No ring');
  return { ring, gap: ring.firstElementChild as HTMLElement };
}

describe('story ring colours', () => {
  it('draws new stories in two brand colours, blue into rose', () => {
    expect(STORY_RING_UNSEEN).toContain('from-brand-primary');
    expect(STORY_RING_UNSEEN).toContain('to-brand-accent');
    const { ring, gap } = ringOf('unseen');
    expect(ring.getAttribute('data-story-ring')).toBe('unseen');
    for (const name of STORY_RING_UNSEEN.split(' ')) expect(ring.classList).toContain(name);
    // The gap between ring and photo glows with both colours.
    expect(gap.getAttribute('data-story-glow')).toBe('true');
    expect(gap.classList).toContain(STORY_RING_GLOW);
    expect(STORY_RING_GLOW).toMatch(/inset.*37_99_235.*inset.*251_113_133/);
    expect(STORY_RING_GLOW_CHILD).toBe(`[&>*]:${STORY_RING_GLOW}`);
  });

  it('keeps seen stories plain grey, without the glow', () => {
    const { ring, gap } = ringOf('seen');
    expect(ring.classList).toContain(STORY_RING_SEEN);
    expect(ring.className).not.toContain('brand-accent');
    expect(gap.hasAttribute('data-story-glow')).toBe(false);
    expect(gap.className).not.toContain('inset');
  });

  it('draws no ring without stories', () => {
    const { ring, gap } = ringOf('none');
    expect(ring.classList).toContain('bg-transparent');
    expect(gap.hasAttribute('data-story-glow')).toBe(false);
  });
});
