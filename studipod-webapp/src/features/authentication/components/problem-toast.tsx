'use client';

import { useEffect } from 'react';

import { notify, type ToastTone } from '@/components/ui/toast';

type ToastContent = Parameters<typeof notify.error>[0];

type ProblemToastProps = ToastContent & { tone: Exclude<ToastTone, 'success'> };

const SHOW = { danger: notify.error, warning: notify.warning, info: notify.info } as const;

/**
 * Shows a toast when a problem appears on an authentication screen, and renders nothing.
 * Rendered where the problem's inline alert used to be, so each new problem (the screen
 * clears the previous one before every attempt) brings a fresh toast. The toast then
 * leaves on its own.
 */
export function ProblemToast({ tone, ...content }: ProblemToastProps) {
  useEffect(() => {
    SHOW[tone](content);
    // Once per problem: the content is read when it appears, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
