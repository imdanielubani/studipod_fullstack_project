'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utilities/cn';

/** The quick reactions above the comment field, in order. */
export const QUICK_EMOJI = [
  { key: 'heart', emoji: '❤️' },
  { key: 'raisedHands', emoji: '🙌' },
  { key: 'fire', emoji: '🔥' },
  { key: 'clap', emoji: '👏' },
  { key: 'cry', emoji: '😢' },
  { key: 'heartEyes', emoji: '😍' },
  { key: 'wow', emoji: '😮' },
  { key: 'laugh', emoji: '😂' },
] as const;

/**
 * A row of eight emoji over the comment field (phones and tablets). Tapping one adds it to
 * the comment where the cursor is; the field keeps focus so the keyboard stays up.
 */
export function QuickEmojiRow({
  onPick,
  className,
}: {
  onPick: (emoji: string) => void;
  className?: string;
}) {
  const t = useTranslations('Feed.QuickEmoji');
  return (
    <div
      role="group"
      aria-label={t('label')}
      className={cn('flex items-center justify-between gap-1', className)}
    >
      {QUICK_EMOJI.map(({ key, emoji }) => (
        <button
          key={key}
          type="button"
          aria-label={t('add', { name: t(`names.${key}`) })}
          // Keeps focus (and the keyboard) on the comment field.
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => onPick(emoji)}
          className="grid size-10 cursor-pointer place-items-center rounded-full text-[26px] leading-none transition-transform duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none active:scale-90 motion-reduce:active:scale-100"
        >
          <span aria-hidden>{emoji}</span>
        </button>
      ))}
    </div>
  );
}

/** Puts an emoji into a field's text at the cursor and says where the cursor goes next. */
export function insertAtCursor(
  text: string,
  emoji: string,
  field: HTMLInputElement | null,
): { text: string; cursor: number } {
  const start = field?.selectionStart ?? text.length;
  const end = field?.selectionEnd ?? text.length;
  return { text: text.slice(0, start) + emoji + text.slice(end), cursor: start + emoji.length };
}
