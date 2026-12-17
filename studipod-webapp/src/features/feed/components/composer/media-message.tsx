'use client';

import { useTranslations } from 'next-intl';

import { ShellIcon, type ShellIconName } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import type { MediaMessage } from './composer-model';

type Tone = 'danger' | 'info' | 'brand' | 'hint';

const TONE: Readonly<Record<Tone, { text: string; icon?: ShellIconName; iconClass?: string }>> = {
  danger: { text: 'text-danger-fg', icon: 'alert', iconClass: 'text-icon-danger' },
  info: { text: 'text-fg-secondary', icon: 'info', iconClass: 'text-info-fg' },
  brand: {
    text: 'text-fg-secondary',
    icon: 'refresh',
    iconClass: 'text-icon-brand motion-safe:animate-spin',
  },
  hint: { text: 'text-fg-secondary' },
};

/**
 * The line under the photos: a wrong file, a file that's too big, a failed upload (with
 * Retry), the upload in progress, the 10 photo limit, a caption without photos, or the hint
 * to describe each photo. Problems are announced as they appear.
 */
export function MediaMessageLine({
  message,
  onRetry,
}: {
  message: MediaMessage;
  onRetry: (id: string) => void;
}) {
  const t = useTranslations('Feed.Composer');
  if (!message) return null;

  let tone: Tone = 'hint';
  let text = '';
  let phoneText: string | null = null;
  switch (message.type) {
    case 'wrongType':
      tone = 'danger';
      text = t('messages.wrongType', { name: message.name });
      break;
    case 'limitReached':
      tone = 'info';
      text = t('messages.limitReached');
      phoneText = t('messages.limitReachedPhone');
      break;
    case 'tooBig':
      tone = 'danger';
      text = t('messages.tooBig', { kind: message.kind, index: message.index, size: message.size });
      break;
    case 'failed':
      tone = 'danger';
      text = t('messages.failed', { kind: message.kind, index: message.index });
      phoneText = t('messages.failedPhone', { kind: message.kind, index: message.index });
      break;
    case 'uploading':
      tone = 'brand';
      text = t('messages.uploading', { count: message.count });
      break;
    case 'captionOnly':
      tone = 'danger';
      text = t('messages.captionOnly');
      break;
    default:
      text = t('messages.describeHint');
  }
  const style = TONE[tone];

  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn(
        'flex animate-fade-in items-start gap-2',
        message.type === 'describeHint' ? 'text-caption' : 'text-body-sm',
        style.text,
        (message.type === 'describeHint' || message.type === 'captionOnly') && 'max-md:hidden',
      )}
    >
      {style.icon ? (
        <ShellIcon name={style.icon} size={16} className={cn('mt-0.5', style.iconClass)} />
      ) : null}
      <p className="flex-1">
        {phoneText ? (
          <>
            <span className="max-md:hidden">{text}</span>
            <span className="md:hidden">{phoneText}</span>
          </>
        ) : (
          text
        )}
      </p>
      {message.type === 'failed' ? (
        <button
          type="button"
          onClick={() => onRetry(message.id)}
          className="cursor-pointer rounded-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none max-md:hidden"
        >
          {t('media.retryShort')}
        </button>
      ) : null}
    </div>
  );
}
