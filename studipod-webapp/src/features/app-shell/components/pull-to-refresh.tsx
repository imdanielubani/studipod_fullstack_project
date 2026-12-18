'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import {
  isPullBlocked,
  isScrolledToTop,
  PULL_MAX,
  PULL_SLOP,
  PULL_TRIGGER,
  pullDistance,
  reloadApp,
} from '../lib/pull-to-refresh';

type Phase = 'idle' | 'pulling' | 'settling' | 'refreshing';
/** The strip the indicator slides down in: the page area, below any top bar. */
type Strip = { left: number; top: number; width: number };

/** The badge's height: it starts just out of sight above the page area. */
const BADGE_PX = 40;

/** The page area the finger is in (below the top bar), or the whole screen elsewhere. */
function stripFor(target: Element): Strip {
  const area = target.closest('#main');
  if (!area) return { left: 0, top: 0, width: window.innerWidth };
  const rect = area.getBoundingClientRect();
  return { left: rect.left, top: Math.max(0, rect.top), width: rect.width };
}

/**
 * Pull to refresh on every page (phones and tablets, and touch-screen laptops). Pull down
 * from the top of a page: a round refresh badge slides down from under the top bar and
 * turns with the pull, turns blue once far enough, and letting go then reloads the app
 * (the reload shows the app icon while the session is restored). Letting go earlier slides
 * it back. Simple motion only: it moves with the finger, no fades.
 */
export function PullToRefresh() {
  const t = useTranslations('Shell.PullToRefresh');
  const [phase, setPhase] = useState<Phase>('idle');
  const [pull, setPull] = useState(0);
  const [strip, setStrip] = useState<Strip | null>(null);
  const isRefreshing = useRef(false);

  useEffect(() => {
    let start: { x: number; y: number; target: Element } | null = null;
    let mode: 'pull' | 'other' | null = null;
    let distance = 0;

    const onStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      const target = event.target instanceof Element ? event.target : null;
      start = null;
      mode = null;
      if (isRefreshing.current || event.touches.length !== 1 || !touch || !target) return;
      if (isPullBlocked(target) || !isScrolledToTop(target)) return;
      start = { x: touch.clientX, y: touch.clientY, target };
    };

    const onMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!start || !touch || mode === 'other') return;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (!mode) {
        if (Math.abs(dx) < PULL_SLOP && Math.abs(dy) < PULL_SLOP) return;
        // Only a downward, mostly vertical drag pulls; sideways swipes stay with the page.
        if (dy <= 0 || Math.abs(dx) >= Math.abs(dy)) {
          mode = 'other';
          return;
        }
        mode = 'pull';
        setStrip(stripFor(start.target));
        setPhase('pulling');
      }
      distance = pullDistance(dy);
      setPull(distance);
    };

    const onEnd = () => {
      if (mode === 'pull') {
        if (distance >= PULL_TRIGGER) {
          isRefreshing.current = true;
          setPhase('refreshing');
          setPull(PULL_TRIGGER);
          // One frame so the spinning badge is on screen before the page unloads.
          window.requestAnimationFrame(() => reloadApp());
        } else {
          setPhase('settling');
          setPull(0);
        }
      }
      start = null;
      mode = null;
      distance = 0;
    };

    const options = { passive: true } as const;
    document.addEventListener('touchstart', onStart, options);
    document.addEventListener('touchmove', onMove, options);
    document.addEventListener('touchend', onEnd, options);
    document.addEventListener('touchcancel', onEnd, options);
    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onEnd);
    };
  }, []);

  const isReady = pull >= PULL_TRIGGER;
  const isRefreshingNow = phase === 'refreshing';

  return (
    <>
      <p role="status" className="sr-only">
        {isRefreshingNow ? t('refreshing') : ''}
      </p>
      {strip && phase !== 'idle' ? (
        // Clipped to the page area, so the badge waits hidden under the top bar.
        <div
          aria-hidden
          data-pull-refresh
          className="pointer-events-none fixed z-40 overflow-hidden"
          style={{ left: strip.left, top: strip.top, width: strip.width, height: PULL_MAX + 16 }}
        >
          <span
            onTransitionEnd={() => {
              if (phase === 'settling') setPhase('idle');
            }}
            className={cn(
              'absolute top-0 left-1/2 -ml-5 grid size-10 place-items-center rounded-full bg-surface shadow-elevation-md ring-1 ring-line',
              phase === 'settling' && 'transition-transform duration-150 ease-out',
            )}
            style={{ transform: `translateY(${pull - BADGE_PX}px)` }}
          >
            <span
              className={cn(
                'grid place-items-center',
                isReady ? 'text-brand-primary' : 'text-icon-strong',
                isRefreshingNow &&
                  'animate-spin [animation-duration:0.8s] motion-reduce:animate-none',
              )}
              style={
                isRefreshingNow
                  ? undefined
                  : { transform: `rotate(${Math.round((pull / PULL_TRIGGER) * 270)}deg)` }
              }
            >
              <ShellIcon name="refresh" size={20} />
            </span>
          </span>
        </div>
      ) : null}
    </>
  );
}
