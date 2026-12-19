'use client';

import { useTranslations } from 'next-intl';
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { notify } from '@/components/ui/toast';
import { MESSAGE_TEXT_MAX } from '@/features/messaging/api';
import { cn } from '@/lib/utilities/cn';

import type { ApiStory } from '../../api/stories';
import type { FeedPerson } from '../../lib/types';
import { ON_DARK_FOCUS } from '../reels/reel-controls';
import { STORY_REACTIONS, useKeyboardInset, useSendStoryReply } from './story-reply';

/** How long "Sent" shows before the story plays on. */
export const SENT_MS = 1200;

type Status = 'idle' | 'sending' | 'sent';

type StoryReplyBarProps = {
  person: FeedPerson;
  story: ApiStory;
  /** Writing, sending or showing "Sent": the story stays on screen (a video keeps playing). */
  onActiveChange: (isActive: boolean) => void;
  /** Report, at the end of the row. */
  trailing?: ReactNode;
};

/**
 * Under a partner's story, like Instagram: quick reactions and a "Send message" field. Typing
 * keeps the story on screen (a video plays on behind the keyboard, looping at its end); the reply goes to them as a direct message with the story's preview,
 * "Sent" shows for a moment and the story plays on. On phones and tablets the field sits on top
 * of the on-screen keyboard while the story stays behind it, unmoved. It never focuses itself.
 */
export function StoryReplyBar({ person, story, onActiveChange, trailing }: StoryReplyBarProps) {
  const t = useTranslations('Feed.Stories.viewer');
  const dismissLabel = useTranslations('Feed.Toasts')('dismiss');
  const send = useSendStoryReply();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const keyboard = useKeyboardInset();

  const isActive = isFocused || text.length > 0 || status !== 'idle';
  useEffect(() => {
    onActiveChange(isActive);
  }, [isActive, onActiveChange]);

  useEffect(() => {
    if (status !== 'sent') return undefined;
    const timer = window.setTimeout(() => setStatus('idle'), SENT_MS);
    return () => window.clearTimeout(timer);
  }, [status]);

  const deliver = async (words: string) => {
    const reply = words.trim();
    if (!reply || status === 'sending') return;
    setStatus('sending');
    try {
      await send(story, person.id, reply);
      setText('');
      inputRef.current?.blur();
      setStatus('sent');
    } catch {
      setStatus('idle');
      notify.error({
        id: 'story-reply',
        title: t('replyFailed'),
        phoneText: t('replyFailed'),
        dismissLabel,
      });
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void deliver(text);
  };

  // Touch: focus without letting the browser scroll the page to the field.
  const onPointerDown = (event: PointerEvent<HTMLInputElement>) => {
    if (event.pointerType === 'mouse' || document.activeElement === event.currentTarget) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
  };
  const onFocus = () => {
    setIsFocused(true);
    if (window.scrollY !== 0 || window.scrollX !== 0) window.scrollTo(0, 0);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // The viewer's keys (arrows, space, Escape) are for the story, not while writing.
    event.stopPropagation();
    if (event.key === 'Escape') event.currentTarget.blur();
  };

  const isSending = status === 'sending';
  return (
    <div
      data-testid="story-reply-bar"
      style={{ transform: keyboard > 0 ? `translateY(-${keyboard}px)` : undefined }}
      className="pointer-events-auto flex w-full flex-col gap-2 transition-transform duration-[180ms] ease-out motion-reduce:transition-none"
    >
      {status === 'sent' ? (
        <p
          role="status"
          className="mx-auto inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-body-sm font-medium text-[#0f172a] motion-safe:animate-pop"
        >
          <ShellIcon name="check" size={16} />
          {t('replySent')}
        </p>
      ) : (
        <ul aria-label={t('reactionsLabel')} className="flex items-center justify-center gap-1">
          {STORY_REACTIONS.map((emoji) => (
            <li key={emoji}>
              <button
                type="button"
                onClick={() => void deliver(emoji)}
                disabled={isSending}
                aria-label={t('reactWith', { emoji })}
                className={cn(
                  'grid size-10 cursor-pointer place-items-center rounded-full text-[22px] leading-none transition-transform duration-150 ease-out hover:scale-110 active:scale-90 disabled:opacity-60 motion-reduce:transition-none',
                  ON_DARK_FOCUS,
                )}
              >
                {emoji}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-2">
        <form onSubmit={onSubmit} className="flex min-w-0 flex-1 items-center">
          <label className="sr-only" htmlFor={`story-reply-${story.id}`}>
            {t('replyLabel', { name: person.name })}
          </label>
          <div className="flex h-11 min-w-0 flex-1 items-center rounded-full border border-white/55 bg-black/25 pr-1 pl-4 focus-within:border-white">
            <input
              ref={inputRef}
              id={`story-reply-${story.id}`}
              type="text"
              value={text}
              maxLength={MESSAGE_TEXT_MAX}
              enterKeyHint="send"
              autoComplete="off"
              placeholder={t('replyPlaceholder')}
              onChange={(event) => setText(event.target.value)}
              onPointerDown={onPointerDown}
              onFocus={onFocus}
              onBlur={() => setIsFocused(false)}
              onKeyDown={onKeyDown}
              disabled={isSending}
              className="min-w-0 flex-1 bg-transparent text-body-md text-white placeholder:text-white/75 focus:outline-none disabled:opacity-60"
            />
            {text.trim() ? (
              <button
                type="submit"
                disabled={isSending}
                aria-busy={isSending}
                className={cn(
                  'h-9 shrink-0 cursor-pointer rounded-full px-3 text-body-sm font-semibold text-white transition-transform duration-150 ease-out active:scale-[0.97] disabled:opacity-60 motion-safe:animate-pop',
                  ON_DARK_FOCUS,
                )}
              >
                {isSending ? t('replySending') : t('replySend')}
              </button>
            ) : null}
          </div>
        </form>
        {trailing}
      </div>
    </div>
  );
}
