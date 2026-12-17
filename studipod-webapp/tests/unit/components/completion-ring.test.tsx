import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { CompletionRing } from '@/components/ui/completion-ring';

const arcOffset = (container: HTMLElement) =>
  Number(container.querySelectorAll('circle')[1]?.getAttribute('stroke-dashoffset'));
const arcLength = (container: HTMLElement) =>
  Number(container.querySelectorAll('circle')[1]?.getAttribute('stroke-dasharray'));

describe('CompletionRing', () => {
  it('shows the percentage and fills the arc to match', () => {
    const { container } = render(<CompletionRing percent={90} />);

    expect(screen.getByText('90%').textContent).toBeTruthy();
    expect(arcOffset(container)).toBeCloseTo(arcLength(container) * 0.1);
  });

  it('keeps the percentage between 0 and 100', () => {
    const { container, rerender } = render(<CompletionRing percent={140} />);
    expect(screen.getByText('100%').textContent).toBeTruthy();
    expect(arcOffset(container)).toBeCloseTo(0);

    rerender(<CompletionRing percent={-5} />);
    expect(screen.getByText('0%').textContent).toBeTruthy();
    expect(arcOffset(container)).toBeCloseTo(arcLength(container));
  });

  it('sizes itself and takes a track colour', () => {
    const { container } = render(
      <CompletionRing percent={50} size={56} trackClassName="stroke-line-brand" />,
    );
    const ring = container.firstElementChild as HTMLElement;

    expect(ring.style.width).toBe('56px');
    expect(container.querySelector('circle')?.getAttribute('class')).toBe('stroke-line-brand');
  });
});
