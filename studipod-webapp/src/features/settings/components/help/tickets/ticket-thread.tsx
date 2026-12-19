'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useState } from 'react';

import { Dialog } from '@/components/ui/dialog';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import { loadSupportApi, type SupportThreadMessage } from '../../../api';
import { useTicketTime } from './ticket-parts';

/**
 * The conversation, oldest first: the candidate's messages on the right in brand blue
 * ("You"), support's on the left in white with the agent's name. Each shows its time and
 * any screenshot as a thumbnail that opens larger.
 */
export function TicketThread({
  ticketId,
  thread,
}: {
  ticketId: string;
  thread: SupportThreadMessage[];
}) {
  const t = useTranslations('Help.Tickets');
  return (
    <ol aria-label={t('conversation')} className="flex flex-col gap-4">
      {thread.map((message) => (
        <ThreadMessage key={message.id} ticketId={ticketId} message={message} />
      ))}
    </ol>
  );
}

function ThreadMessage({ ticketId, message }: { ticketId: string; message: SupportThreadMessage }) {
  const t = useTranslations('Help.Tickets');
  const timeOf = useTicketTime();
  const isMine = message.from === 'candidate';
  return (
    <li
      data-from={message.from}
      className={cn(
        'flex animate-enter flex-col gap-1',
        isMine ? 'items-end pl-8 md:pl-16' : 'items-start pr-8 md:pr-16',
      )}
    >
      <p className="flex items-center gap-1.5 px-1 text-caption text-fg-tertiary">
        {isMine ? null : <ShellIcon name="help" size={12} className="text-icon-brand" />}
        <span className="font-medium text-fg-secondary">
          {isMine ? t('you') : message.authorName}
        </span>
        <span aria-hidden>·</span>
        <time dateTime={message.createdAt}>{timeOf(message.createdAt)}</time>
      </p>
      <div
        className={cn(
          'flex max-w-full flex-col gap-2 rounded-2xl px-4 py-3 text-body-md break-words whitespace-pre-wrap',
          isMine
            ? 'rounded-tr-md bg-action-primary text-on-brand'
            : 'rounded-tl-md border border-line bg-surface text-fg',
        )}
      >
        {message.body}
      </div>
      {message.hasScreenshot ? (
        <ScreenshotThumb ticketId={ticketId} messageId={message.id} />
      ) : null}
    </li>
  );
}

type ShotState = { status: 'loading' } | { status: 'ready'; url: string } | { status: 'failed' };

/** A message's screenshot, fetched with the access token and shown from an object URL. */
function useScreenshotUrl(ticketId: string, messageId: string): ShotState {
  const [state, setState] = useState<ShotState>({ status: 'loading' });
  useEffect(() => {
    let isCurrent = true;
    let url: string | null = null;
    loadSupportApi()
      .then((api) => api.screenshot(ticketId, messageId))
      .then(
        (blob) => {
          if (!isCurrent) return;
          if (typeof URL.createObjectURL !== 'function') {
            setState({ status: 'failed' });
            return;
          }
          url = URL.createObjectURL(blob);
          setState({ status: 'ready', url });
        },
        () => {
          if (isCurrent) setState({ status: 'failed' });
        },
      );
    return () => {
      isCurrent = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [ticketId, messageId]);
  return state;
}

function ScreenshotThumb({ ticketId, messageId }: { ticketId: string; messageId: string }) {
  const t = useTranslations('Help.Tickets');
  const shot = useScreenshotUrl(ticketId, messageId);
  const [isOpen, setIsOpen] = useState(false);
  const titleId = useId();

  if (shot.status === 'failed') {
    return (
      <p className="flex items-center gap-1.5 px-1 text-caption text-fg-tertiary">
        <ShellIcon name="image" size={14} />
        {t('screenshotUnavailable')}
      </p>
    );
  }
  if (shot.status === 'loading') {
    return (
      <span
        aria-hidden
        className="block h-24 w-32 animate-shimmer rounded-xl bg-subtle motion-reduce:animate-none"
      />
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label={t('screenshotOpen')}
        className="cursor-zoom-in overflow-hidden rounded-xl border border-line transition-transform duration-150 ease-out hover:scale-[1.02] focus-visible:shadow-focus focus-visible:outline-none active:scale-[0.98]"
      >
        {/* A private object URL: next/image can't optimise it. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={shot.url}
          alt={t('screenshotAlt')}
          className="block h-24 w-32 animate-pop object-cover md:h-28 md:w-40"
        />
      </button>
      <Dialog
        open={isOpen}
        labelledBy={titleId}
        onDismiss={() => setIsOpen(false)}
        className="md:w-[min(760px,calc(100vw-64px))]"
      >
        <div className="flex items-center gap-3">
          <h2 id={titleId} className="min-w-0 flex-1 text-h4 font-semibold text-fg">
            {t('screenshotTitle')}
          </h2>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label={t('screenshotClose')}
            data-autofocus
            className="grid size-9 cursor-pointer place-items-center rounded-full text-icon-strong hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
          >
            <ShellIcon name="x" size={18} />
          </button>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={shot.url}
          alt={t('screenshotAlt')}
          className="max-h-[70vh] w-full animate-pop rounded-lg object-contain"
        />
      </Dialog>
    </>
  );
}
