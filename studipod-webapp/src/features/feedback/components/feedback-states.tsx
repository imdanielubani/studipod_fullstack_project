'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, type ReactNode } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { ShellIcon, type ShellIconName } from '@/components/ui/icon';
import { Bone } from '@/features/app-shell/components/page-states';
import { SESSIONS_ROUTES } from '@/features/sessions/lib/sample-sessions';
import { cn } from '@/lib/utilities/cn';

/** Bones in the shape of the session card and the rating and tags cards. */
export function FeedbackLoading() {
  const t = useTranslations('Feedback');
  return (
    <div role="status" aria-label={t('loading')} className="flex flex-col gap-4 md:gap-5">
      <div className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-4 md:p-6">
        <Bone className="size-12 shrink-0 rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          <Bone className="h-4 w-1/2" />
          <Bone className="h-3 w-2/3" />
        </div>
      </div>
      {[0, 1].map((index) => (
        <div
          key={index}
          className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 md:p-6"
        >
          <Bone className="h-4 w-1/3" />
          <Bone className="h-10 w-2/3" />
        </div>
      ))}
      <span className="sr-only">{t('loading')}</span>
    </div>
  );
}

type FeedbackMessageProps = {
  icon: ShellIconName;
  tone?: 'brand' | 'danger' | 'success';
  title: string;
  body: string;
  footnote?: string;
  /** Move focus to the title when it shows (after sending), so the change is heard. */
  takesFocus?: boolean;
  children?: ReactNode;
};

const TONES = {
  brand: 'bg-brand-soft text-icon-brand',
  danger: 'bg-danger-bg text-icon-danger',
  success: 'bg-success-bg text-icon-success',
} as const;

/** The card behind every closed, unavailable, error and thank-you state. */
export function FeedbackMessage({
  icon,
  tone = 'brand',
  title,
  body,
  footnote,
  takesFocus = false,
  children,
}: FeedbackMessageProps) {
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (takesFocus) titleRef.current?.focus({ preventScroll: false });
  }, [takesFocus]);
  return (
    <section
      aria-labelledby={titleId}
      className="flex w-full animate-pop flex-col items-center gap-3 rounded-2xl border border-line bg-surface px-5 py-8 text-center md:gap-4 md:px-10 md:py-12"
    >
      <span
        aria-hidden
        className={cn('grid size-14 animate-pop place-items-center rounded-full', TONES[tone])}
      >
        <ShellIcon name={icon} size={28} />
      </span>
      <h2
        id={titleId}
        ref={titleRef}
        tabIndex={takesFocus ? -1 : undefined}
        className="text-h3 font-semibold text-fg focus:outline-none"
      >
        {title}
      </h2>
      <p className="max-w-[440px] text-body-md text-fg-secondary">{body}</p>
      {children ? (
        <div className="mt-2 flex w-full flex-col gap-3 md:w-auto md:flex-row md:justify-center">
          {children}
        </div>
      ) : null}
      {footnote ? <p className="text-caption text-fg-tertiary">{footnote}</p> : null}
    </section>
  );
}

/** "Back to Sessions", as a primary or secondary button. */
export function BackToSessions({ variant = 'primary' }: { variant?: 'primary' | 'secondary' }) {
  const t = useTranslations('Feedback.sent');
  return (
    <Link
      href={`${SESSIONS_ROUTES.list}?tab=history` as Route}
      className={cn(buttonVariants({ variant, size: 'md' }), 'h-12 w-full md:h-10 md:w-auto')}
    >
      {t('back')}
    </Link>
  );
}
