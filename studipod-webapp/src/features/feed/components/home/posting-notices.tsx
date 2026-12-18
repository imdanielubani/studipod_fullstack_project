'use client';

import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { ShellIcon, type ShellIconName } from '@/components/ui/icon';
import { notify } from '@/components/ui/toast';
import { settingsHref } from '@/features/settings/lib/sections';
import { cn } from '@/lib/utilities/cn';
import { useSessionStore } from '@/stores/session-store';

import { isFeedLive } from '../../api';
import { usePostingStatusQuery } from '../../hooks/use-feed-queries';
import { MY_EXAMS } from '../../lib/sample-feed';
import { POSTING_PAUSED_UNTIL } from './feed-home-sample';
import type { PostingState } from './feed-preview';

const LONG_DATE = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' } as const;

/** "Tue 22 Dec 2026", read in the viewer's language without commas. */
export function useLongDate(): (iso: string) => string {
  const format = useFormatter();
  return (iso) => format.dateTime(new Date(`${iso}T12:00:00`), LONG_DATE).replaceAll(',', '');
}

/** "2026-12-22" in the viewer's own time zone, for a moment the API gives. */
export function localDay(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export type FeedPosting = {
  state: PostingState;
  /** The day posting opens again (ISO day), while it is paused. */
  pausedUntil: string;
  /** Your first exam, for "Share … with Final FRCA candidates". */
  exam: string;
  /** False with the API when My exams is empty. */
  hasExams: boolean;
};

/**
 * Whether you can post. With the API it comes from GET /feed/status (email confirmed, no
 * pause); offline still wins. On the sample it follows the `?preview=` state.
 */
export function useFeedPosting(previewState: PostingState): FeedPosting {
  const status = usePostingStatusQuery();
  if (!isFeedLive()) {
    return {
      state: previewState,
      pausedUntil: POSTING_PAUSED_UNTIL,
      exam: MY_EXAMS[0] ?? '',
      hasExams: true,
    };
  }
  const data = status.data;
  const fromServer: PostingState =
    data?.reason === 'emailNotVerified'
      ? 'verifyEmail'
      : data?.reason === 'paused'
        ? 'paused'
        : 'allowed';
  return {
    state: previewState === 'allowed' ? fromServer : previewState,
    pausedUntil: data?.pausedUntil ? localDay(data.pausedUntil) : POSTING_PAUSED_UNTIL,
    exam: data?.exams[0]?.name ?? '',
    hasExams: data ? data.exams.length > 0 : true,
  };
}

/** Your first exam's name (the API's My exams, or the sample's). */
export function useFeedExamName(): string {
  return useFeedPosting('allowed').exam;
}

/**
 * What happens when you try to post while you can't: a short toast says why. Returns null
 * while posting is open.
 */
export function usePostingGate(
  state: PostingState,
  pausedUntil: string = POSTING_PAUSED_UNTIL,
): (() => void) | null {
  const t = useTranslations('Feed.Home');
  const longDate = useLongDate();
  if (state === 'allowed') return null;
  return () => {
    const content =
      state === 'verifyEmail'
        ? {
            title: t('verify.blocked'),
            description: t('verify.blockedBody'),
            icon: 'mail' as const,
          }
        : state === 'paused'
          ? {
              title: t('paused.blocked'),
              description: t('paused.blockedBody', { date: longDate(pausedUntil) }),
            }
          : {
              title: t('offline.blocked'),
              description: t('offline.blockedBody'),
              icon: 'wifi-off' as const,
            };
    notify.info({ id: 'feed-posting-blocked', dismissLabel: t('dismiss'), ...content });
  };
}

type NoticeProps = {
  tone: 'info' | 'warning';
  icon: ShellIconName;
  title: string;
  body: string;
  action?: ReactNode;
  className?: string;
};

/** A tinted notice card in the feed column (design "Alert/…"). */
export function FeedNotice({ tone, icon, title, body, action, className }: NoticeProps) {
  return (
    <section
      aria-label={title}
      className={cn(
        'flex animate-enter gap-3 border-y px-4 py-3.5 md:rounded-xl md:border',
        tone === 'info' ? 'border-info-subtle bg-info-bg' : 'border-warning-subtle bg-warning-bg',
        className,
      )}
    >
      <ShellIcon
        name={icon}
        size={20}
        className={cn('mt-0.5 shrink-0', tone === 'info' ? 'text-icon-brand' : 'text-icon-warning')}
      />
      {/* Phones: the text takes the row, so an action drops under it, lined up with the text. */}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 max-md:basis-[calc(100%-2rem)]">
        <p className="text-body-md font-medium text-fg">{title}</p>
        <p className="text-[13px] leading-[18px] text-fg-secondary">{body}</p>
      </div>
      {action}
    </section>
  );
}

/** "Verify your email to post" with Resend email (design "Alert/Verify email"). */
export function VerifyEmailNotice() {
  const t = useTranslations('Feed.Home.verify');
  const tHome = useTranslations('Feed.Home');
  const email = useSessionStore((state) => state.session?.candidate.email ?? null);
  const resend = () =>
    notify.success({
      id: 'feed-verify-resent',
      title: t('resent'),
      description: t('resentBody'),
      dismissLabel: tHome('dismiss'),
    });
  return (
    <FeedNotice
      tone="info"
      icon="mail"
      title={t('title')}
      body={email ? t('body', { email }) : t('bodyNoEmail')}
      className="max-md:flex-wrap md:items-center"
      action={
        <button
          type="button"
          onClick={resend}
          className="h-8 shrink-0 cursor-pointer rounded-lg border border-line-strong bg-surface px-3 text-caption font-medium text-fg transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none active:scale-[0.97] max-md:ml-8"
        >
          {t('resend')}
        </button>
      }
    />
  );
}

/** "You can’t post until …" with Why? (design "Posting paused"); it takes the composer’s place. */
export function PostingPausedNotice({ until = POSTING_PAUSED_UNTIL }: { until?: string }) {
  const t = useTranslations('Feed.Home.paused');
  const longDate = useLongDate();
  return (
    <FeedNotice
      tone="warning"
      icon="alert"
      title={t('title', { date: longDate(until) })}
      body={t('body')}
      className="max-md:flex-wrap md:rounded-2xl md:px-5 md:py-4"
      action={
        <Link
          href={settingsHref('standing')}
          aria-label={t('whyLabel')}
          className="shrink-0 self-start rounded-sm text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none max-md:ml-8"
        >
          {t('why')}
        </Link>
      }
    />
  );
}

/** "Your post is waiting for review" above your post (design "Alert/Waiting for review"). */
export function ReviewNotice() {
  const t = useTranslations('Feed.Home.review');
  return <FeedNotice tone="warning" icon="clock" title={t('title')} body={t('body')} />;
}

/** The offline banner over posts from your last visit (design "Banner/Offline"). */
export function OfflineBanner({ text, short }: { text: string; short?: string }) {
  return (
    <div
      role="status"
      className="flex animate-fade-in items-center gap-3 border-b border-warning-subtle bg-warning-bg px-4 py-3 md:rounded-xl md:border"
    >
      <ShellIcon name="wifi-off" size={20} className="shrink-0 text-icon-warning" />
      <p className="flex-1 text-[13px] leading-[18px] text-fg">
        {short ? (
          <>
            <span className="md:hidden">{short}</span>
            <span className="max-md:hidden">{text}</span>
          </>
        ) : (
          text
        )}
      </p>
    </div>
  );
}
