import type { CSSProperties } from 'react';

import { cn } from '@/lib/utilities/cn';

/** Track and arc thickness as a share of the ring's size (5.76px on a 64px ring). */
const STROKE_RATIO = 0.09;

type CompletionRingProps = {
  /** 0 to 100. */
  percent: number;
  /** Outer size in pixels. */
  size?: number;
  /** The unfilled part of the circle; light grey unless the background needs more contrast. */
  trackClassName?: string;
  className?: string;
};

/**
 * How complete something is: a grey track with a blue arc from 12 o'clock and the
 * percentage inside. The arc draws itself once (reduced motion: drawn already).
 */
export function CompletionRing({
  percent,
  size = 64,
  trackClassName = 'stroke-subtle',
  className,
}: CompletionRingProps) {
  const clamped = Math.min(100, Math.max(0, percent));
  const stroke = size * STROKE_RATIO;
  const radius = (size - stroke) / 2;
  const centre = size / 2;
  const circumference = 2 * Math.PI * radius;
  return (
    <span
      className={cn('relative grid shrink-0 place-items-center rounded-full', className)}
      style={{ width: size, height: size }}
    >
      <svg aria-hidden viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90">
        <circle
          cx={centre}
          cy={centre}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          className={trackClassName}
        />
        <circle
          cx={centre}
          cy={centre}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped / 100)}
          className="stroke-action-primary motion-safe:animate-[ring-draw_700ms_var(--motion-ease-out)_backwards]"
          style={{ '--ring-from': circumference } as CSSProperties}
        />
      </svg>
      <span className="relative text-body-md font-medium text-fg">{clamped}%</span>
    </span>
  );
}
