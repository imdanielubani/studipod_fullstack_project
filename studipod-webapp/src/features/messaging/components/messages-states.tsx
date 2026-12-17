'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { Bone } from '@/features/app-shell/components/page-states';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import { SAMPLE_ERROR_REFERENCE } from '../lib/sample-messages';

/** Loading: rows shaped like conversations (a 44px circle and two lines). */
export function ListSkeleton() {
  const t = useTranslations('Messages');
  return (
    <div role="status" aria-label={t('loading')} className="flex flex-col">
      {['w-[72%]', 'w-[56%]', 'w-[64%]', 'w-[48%]', 'w-[60%]'].map((width) => (
        <div key={width} className="flex items-center gap-3 px-4 py-3">
          <Bone className="size-11 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Bone className={cn('h-3.5', width)} />
            <Bone className="h-3 w-[85%]" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Loading: bubbles on both sides where the thread will be. */
export function ThreadSkeleton() {
  return (
    <div aria-hidden className="flex flex-1 flex-col justify-end gap-4 bg-canvas px-6 py-4">
      <Bone className="mx-auto h-3 w-24" />
      <div className="flex items-end gap-2">
        <Bone className="size-7 shrink-0 rounded-full" />
        <Bone className="h-10 w-[46%] rounded-2xl" />
      </div>
      <Bone className="ml-auto h-10 w-[38%] rounded-2xl" />
      <div className="flex items-end gap-2">
        <Bone className="size-7 shrink-0 rounded-full" />
        <Bone className="h-16 w-[56%] rounded-2xl" />
      </div>
      <Bone className="ml-auto h-10 w-[30%] rounded-2xl" />
    </div>
  );
}

type StatePanelProps = {
  icon: ShellIconName;
  tone: 'brand' | 'danger' | 'neutral';
  title: string;
  body?: string;
  children?: ReactNode;
  className?: string;
};

const ICON_TONES = {
  brand: 'bg-brand-soft text-icon-brand',
  danger: 'bg-danger-bg text-icon-danger',
  neutral: 'bg-subtle text-fg-tertiary',
} as const;

/** Phones: the conversation list card has no height of its own, so a state fills the screen. */
const PHONE_FILL = 'max-md:min-h-[max(360px,calc(100dvh-300px))]';

/** An icon in a circle, a title, a line and an action, centred in its pane. */
export function StatePanel({ icon, tone, title, body, children, className }: StatePanelProps) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        'flex flex-1 animate-pop flex-col items-center justify-center gap-3 px-6 py-10 text-center',
        className,
      )}
    >
      <span
        aria-hidden
        className={cn('grid size-[52px] place-items-center rounded-full', ICON_TONES[tone])}
      >
        <ShellIcon name={icon} size={22} />
      </span>
      <h2 id={titleId} className="text-h4 font-semibold text-fg">
        {title}
      </h2>
      {body ? <p className="max-w-[300px] text-body-sm text-fg-secondary">{body}</p> : null}
      {children}
    </section>
  );
}

/** No conversations at all: connect with partners first. */
export function ListEmpty() {
  const t = useTranslations('Messages.empty');
  return (
    <StatePanel
      icon="message"
      tone="brand"
      title={t('title')}
      body={t('body')}
      className={PHONE_FILL}
    >
      <Link href={SHELL_ROUTES.partners} className={cn(buttonVariants({ size: 'md' }), 'mt-1')}>
        <ShellIcon name="search-user" size={18} />
        {t('action')}
      </Link>
    </StatePanel>
  );
}

export type TabEmptyKind = 'unread' | 'groups' | 'archived' | 'allArchived' | 'requests';

const TAB_EMPTY_ICONS: Record<TabEmptyKind, ShellIconName> = {
  unread: 'check-circle',
  groups: 'groups',
  archived: 'folder',
  allArchived: 'folder',
  requests: 'mail',
};

/**
 * A tab with nothing in it (Unread, Groups, Archived, Message requests, or All when every
 * chat is archived): an icon, a title, a line and, where it helps, the way forward.
 */
export function TabEmpty({
  kind,
  onShowArchived,
}: {
  kind: TabEmptyKind;
  /** All, when every chat is archived: switches to the Archived tab. */
  onShowArchived?: () => void;
}) {
  const t = useTranslations('Messages.emptyTab');
  return (
    <StatePanel
      icon={TAB_EMPTY_ICONS[kind]}
      tone={kind === 'unread' ? 'brand' : 'neutral'}
      title={t(`${kind}Title`)}
      body={t(`${kind}Body`)}
      className={PHONE_FILL}
    >
      {kind === 'groups' ? (
        <Link
          href={SHELL_ROUTES.groups}
          className={cn(buttonVariants({ size: 'md', variant: 'secondary' }), 'mt-1')}
        >
          <ShellIcon name="groups" size={18} />
          {t('groupsAction')}
        </Link>
      ) : null}
      {kind === 'allArchived' && onShowArchived ? (
        <Button variant="secondary" size="md" onClick={onShowArchived} className="mt-1">
          <ShellIcon name="folder" size={18} />
          {t('allArchivedAction')}
        </Button>
      ) : null}
    </StatePanel>
  );
}

/** The conversations didn't load: Try again, with a reference for support. */
export function ListError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('Messages.error');
  return (
    <StatePanel
      icon="alert"
      tone="danger"
      title={t('title')}
      body={t('body')}
      className={PHONE_FILL}
    >
      <Button variant="secondary" size="md" onClick={onRetry} className="mt-1">
        <ShellIcon name="refresh" size={18} />
        {t('retry')}
      </Button>
      <p className="text-caption text-fg-tertiary">
        {t('reference', { reference: SAMPLE_ERROR_REFERENCE })}
      </p>
    </StatePanel>
  );
}
