'use client';

import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

import { Avatar } from '@/features/app-shell/components/avatar';
import { toneFor } from '@/features/sessions/lib/session-mapper';
import { cn } from '@/lib/utilities/cn';
import { keepFocus } from '@/lib/utilities/focus';

import type { MentionCandidate } from '../lib/mentions';

/**
 * The members matching "@name" above the message box. The box keeps focus (it points at the
 * highlighted one with aria-activedescendant); pressing an option never moves focus, so a
 * touch screen's keyboard stays as it was.
 */
export function MentionSuggestions({
  id,
  optionId,
  suggestions,
  activeIndex,
  onPick,
  onHover,
}: {
  id: string;
  optionId: (index: number) => string;
  suggestions: readonly MentionCandidate[];
  activeIndex: number;
  onPick: (candidate: MentionCandidate) => void;
  onHover: (index: number) => void;
}) {
  const t = useTranslations('Messages.composer');

  // The highlighted one stays in view as the arrows move through a long list.
  useEffect(() => {
    if (activeIndex < 0) return;
    document.getElementById(optionId(activeIndex))?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex, optionId]);

  return (
    <ul
      id={id}
      role="listbox"
      aria-label={t('mentionsLabel')}
      className={cn(
        'absolute inset-x-0 bottom-full z-30 mb-2 flex max-h-72 animate-enter flex-col gap-0.5 overflow-y-auto',
        'rounded-xl border border-line bg-surface p-1 shadow-lg md:max-w-sm',
      )}
    >
      {suggestions.map((candidate, index) => {
        const isActive = index === activeIndex;
        return (
          <li
            key={candidate.id}
            id={optionId(index)}
            role="option"
            aria-selected={isActive}
            onMouseDown={keepFocus}
            onMouseMove={() => {
              if (!isActive) onHover(index);
            }}
            onClick={() => onPick(candidate)}
            className={cn(
              'flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-1.5 text-body-md text-fg md:min-h-10',
              'transition-colors duration-100 ease-out',
              isActive ? 'bg-subtle' : 'bg-transparent',
            )}
          >
            <Avatar
              initials={candidate.initials ?? initialsOf(candidate.name)}
              photoUrl={candidate.avatarUrl ?? null}
              tone={toneFor(candidate.id)}
              size={28}
            />
            <span className="min-w-0 truncate">{candidate.name}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** "Sarah Kelly" → "SK". */
function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/);
  const first = words[0]?.charAt(0) ?? '';
  const last = words.length > 1 ? (words.at(-1)?.charAt(0) ?? '') : '';
  return `${first}${last}`.toUpperCase();
}
