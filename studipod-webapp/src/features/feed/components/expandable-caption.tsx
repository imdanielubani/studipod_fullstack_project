'use client';

import { useTranslations } from 'next-intl';
import { useLayoutEffect, useRef, useState } from 'react';

import { cn } from '@/lib/utilities/cn';

const CLAMP: Readonly<Record<2 | 3, string>> = { 2: 'line-clamp-2', 3: 'line-clamp-3' };

type ExpandableCaptionProps = {
  text: string;
  /** How many lines show before "See more". */
  lines?: 2 | 3;
  /** Light text on the dark viewers and reels; dark text on the white Feed. */
  isOnDark?: boolean;
  className?: string;
  textClassName?: string;
};

/**
 * A post's or reel's description: a few lines, then "See more" when there is more to read.
 * "See more" opens the whole description and "See less" folds it again. It only shows when
 * the words really run past the fold, measured again whenever the width changes.
 */
export function ExpandableCaption({
  text,
  lines = 3,
  isOnDark,
  className,
  textClassName,
}: ExpandableCaptionProps) {
  const t = useTranslations('Feed.Caption');
  const textRef = useRef<HTMLParagraphElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isLong, setIsLong] = useState(false);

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
        {text}
      </p>
      {isLong || isOpen ? (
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
