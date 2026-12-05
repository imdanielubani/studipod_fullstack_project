'use client';

import type { Route } from 'next';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useId, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

export const TOUR_STEPS = ['partners', 'sessions', 'messages'] as const;
export type TourStep = (typeof TOUR_STEPS)[number];

/** Where each step points: the same destination in the sidebar or the phone tab bar. */
const TARGETS: Record<TourStep, Route> = {
  partners: SHELL_ROUTES.partners,
  sessions: SHELL_ROUTES.sessions,
  messages: SHELL_ROUTES.messages,
};

const CARD_WIDTH = 320;
const GAP = 12;
const EDGE = 16;
const SPOTLIGHT_PAD = 4;

type Rect = { top: number; left: number; width: number; height: number };
type Placement = { side: 'right' | 'top'; card: { top: number; left: number }; arrow: number };

/** The visible navigation link for a destination (sidebar on tablet and up, tab bar on phones). */
function findTarget(href: Route): HTMLElement | null {
  const links = Array.from(document.querySelectorAll<HTMLElement>(`nav a[href="${href}"]`));
  return links.find((link) => link.getClientRects().length > 0) ?? null;
}

function measure(target: HTMLElement | null): Rect | null {
  if (!target) return null;
  const box = target.getBoundingClientRect();
  return { top: box.top, left: box.left, width: box.width, height: box.height };
}

/**
 * Beside the link when there is room on its right (the sidebar), otherwise above it (the
 * phone tab bar). The card stays 16px inside the window; the arrow keeps pointing at the link.
 */
function place(target: Rect, cardHeight: number): Placement {
  const width = Math.min(CARD_WIDTH, window.innerWidth - EDGE * 2);
  const right = target.left + target.width + GAP;
  if (right + width + EDGE <= window.innerWidth && target.left < window.innerWidth / 2) {
    const top = Math.max(EDGE, Math.min(target.top - 8, window.innerHeight - cardHeight - EDGE));
    return {
      side: 'right',
      card: { top, left: right },
      arrow: target.top + target.height / 2 - top,
    };
  }
  const centre = target.left + target.width / 2;
  const left = Math.max(EDGE, Math.min(centre - width / 2, window.innerWidth - width - EDGE));
  return {
    side: 'top',
    card: { top: target.top - GAP - cardHeight, left },
    arrow: centre - left,
  };
}

type IntroTourProps = {
  step: TourStep | null;
  exam: string;
  onBack: () => void;
  onNext: () => void;
  /** Skip tour, Escape, or Done on the last step. */
  onFinish: () => void;
};

/**
 * The three-step tour (design "new user intro (tour 1–3 of 3)"): the page dims, the link
 * for each step is lit up in the sidebar (tab bar on phones) and a small card beside it
 * explains it, with the step dots, Skip tour, Back and Next (Done on the last step).
 * A modal <dialog>, so focus stays in the card and the page behind is inert.
 *
 * Motion: the light moves from link to link (250ms) and each card fades in towards its
 * link; with reduced motion they appear in place.
 */
export function IntroTour({ step, exam, onBack, onNext, onFinish }: IntroTourProps) {
  const t = useTranslations('Home.intro');
  const titleId = useId();
  const bodyId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const [placement, setPlacement] = useState<Placement | null>(null);

  const update = useCallback(() => {
    if (!step) return;
    const next = measure(findTarget(TARGETS[step]));
    setRect(next);
    setPlacement(next ? place(next, cardRef.current?.offsetHeight ?? 160) : null);
  }, [step]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (step && !dialog.open) dialog.showModal();
    if (!step && dialog.open) dialog.close();
  }, [step]);

  // Measure on the next frame, then again once the card has its real height.
  useEffect(() => {
    let second = 0;
    const first = requestAnimationFrame(() => {
      update();
      second = requestAnimationFrame(update);
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [update]);

  useEffect(() => {
    if (!step) return undefined;
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [step, update]);

  // Each step moves focus to its main button.
  useEffect(() => {
    if (step) cardRef.current?.querySelector<HTMLElement>('[data-tour-primary]')?.focus();
  }, [step]);

  const index = step ? TOUR_STEPS.indexOf(step) : 0;
  const isLast = index === TOUR_STEPS.length - 1;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onCancel={(event) => {
        event.preventDefault();
        onFinish();
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-0 backdrop:bg-transparent"
    >
      {step ? (
        <>
          {/* The dimmed page with a lit window over the link. */}
          <div
            aria-hidden
            className={cn(
              'pointer-events-none fixed rounded-lg bg-surface/10 shadow-[0_0_0_9999px_var(--color-overlay)] ring-2 ring-surface',
              'transition-[top,left,width,height] duration-250 ease-out motion-reduce:transition-none',
              !rect && 'opacity-0',
            )}
            style={
              rect
                ? {
                    top: rect.top - SPOTLIGHT_PAD,
                    left: rect.left - SPOTLIGHT_PAD,
                    width: rect.width + SPOTLIGHT_PAD * 2,
                    height: rect.height + SPOTLIGHT_PAD * 2,
                  }
                : { inset: 0, boxShadow: 'none', background: 'var(--color-overlay)' }
            }
          />

          <div
            key={step}
            ref={cardRef}
            className={cn(
              'fixed flex flex-col gap-2 rounded-xl bg-surface p-4 shadow-elevation-xl',
              'animate-in duration-200 ease-out fade-in-0 motion-reduce:animate-none',
              placement?.side === 'top' ? 'slide-in-from-bottom-1' : 'slide-in-from-left-1',
              !placement && 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2',
            )}
            style={{
              width: `min(${CARD_WIDTH}px, calc(100vw - ${EDGE * 2}px))`,
              ...(placement ? placement.card : {}),
            }}
          >
            {placement ? (
              <span
                aria-hidden
                className={cn(
                  'absolute size-3 rotate-45 bg-surface',
                  placement.side === 'right' ? '-left-1.5' : '-bottom-1.5',
                )}
                style={
                  placement.side === 'right'
                    ? { top: placement.arrow - 6 }
                    : { left: placement.arrow - 6 }
                }
              />
            ) : null}
            <p className="text-caption font-semibold tracking-wide text-link uppercase">
              {t('step', { step: index + 1, total: TOUR_STEPS.length })}
            </p>
            <h2 id={titleId} className="text-h4 font-semibold text-fg">
              {t(`steps.${step}.title`)}
            </h2>
            <p id={bodyId} className="text-body-sm text-fg-secondary">
              {t(`steps.${step}.body`, { exam })}
            </p>
            <div className="mt-2 flex items-center gap-2">
              <span aria-hidden className="mr-auto flex gap-1.5">
                {TOUR_STEPS.map((entry, dot) => (
                  <span
                    key={entry}
                    className={cn(
                      'size-1.5 rounded-full transition-colors duration-200 ease-out',
                      dot === index ? 'bg-action-primary' : 'bg-line-strong',
                    )}
                  />
                ))}
              </span>
              {isLast ? null : (
                <button
                  type="button"
                  onClick={onFinish}
                  className="h-9 cursor-pointer rounded-md px-1.5 text-body-sm font-medium whitespace-nowrap text-fg-secondary hover:text-fg focus-visible:shadow-focus focus-visible:outline-none"
                >
                  {t('skipTour')}
                </button>
              )}
              {index > 0 ? (
                <Button variant="secondary" size="sm" onClick={onBack} className="h-9">
                  {t('back')}
                </Button>
              ) : null}
              <Button
                size="sm"
                onClick={isLast ? onFinish : onNext}
                data-tour-primary
                className="h-9"
              >
                {isLast ? t('done') : t('next')}
              </Button>
            </div>
          </div>
        </>
      ) : null}
    </dialog>
  );
}
