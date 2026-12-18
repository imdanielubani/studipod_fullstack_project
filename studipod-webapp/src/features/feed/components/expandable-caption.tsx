'use client';

import { useTranslations } from 'next-intl';
import { useLayoutEffect, useRef, useState } from 'react';

import { cn } from '@/lib/utilities/cn';

const CLAMP: Readonly<Record<2 | 3 | 6, string>> = {
  2: 'line-clamp-2',
  3: 'line-clamp-3',
  6: 'line-clamp-6',
};

type ExpandableCaptionProps = {
  text: string;
  /** How many lines show before "See more". */
  lines?: 2 | 3 | 6;
  /** Longer than this, the description is cut at a word and "See more" shows, on any screen. */
  maxChars?: number;
  /** Light text on the dark viewers and reels; dark text on the white Feed. */
  isOnDark?: boolean;
  className?: string;
  textClassName?: string;
};

/** The start of `text`, cut at the last whole word that fits in `maxChars`. */
export function shortenAtWord(text: string, maxChars: number): string | null {
  if (text.length <= maxChars) return null;
  const cut = text.slice(0, maxChars);
  const lastSpace = cut.search(/\s\S*$/);
  return `${(lastSpace > maxChars / 2 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/**
 * A post's or reel's description: the start of it, then "See more" when there is more to
 * read. "See more" opens the whole description and "See less" folds it again. It shows when
 * the description is longer than `maxChars`, or runs past `lines` on a narrow screen
 * (measured again whenever the width changes).
 */
export function ExpandableCaption({
  text,
  lines = 2,
  maxChars = 90,
  isOnDark,
  className,
  textClassName,
}: ExpandableCaptionProps) {
  const t = useTranslations('Feed.Caption');
  const textRef = useRef<HTMLParagraphElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isLong, setIsLong] = useState(false);
  const short = shortenAtWord(text, maxChars);

  useLayoutEffect(() => {
    const element = textRef.current;
    if (!element || isOpen) return undefined;
    const measure = () => setIsLong(element.scrollHeight > element.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [isOpen, text]);

  return (
    <div className={className}>
      <p
        ref={textRef}
        className={cn('whitespace-pre-line', !isOpen && CLAMP[lines], textClassName)}
      >
        {isOpen ? text : (short ?? text)}
      </p>
      {short || isLong || isOpen ? (
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={(event) => {
            // Inside a reel or a photo the tap must not also pause it or open the post.
            event.stopPropagation();
            setIsOpen((value) => !value);
          }}
          className={cn(
            'mt-0.5 cursor-pointer rounded-sm text-left font-medium transition-colors duration-150 ease-out focus-visible:outline-none',
            isOnDark
              ? 'text-white/85 hover:text-white focus-visible:ring-2 focus-visible:ring-white/70'
              : 'text-fg-secondary hover:text-fg focus-visible:shadow-focus',
          )}
        >
          {isOpen ? t('seeLess') : t('seeMore')}
        </button>
      ) : null}
    </div>
  );
}
