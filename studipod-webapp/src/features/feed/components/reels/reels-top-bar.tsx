'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useRef, type KeyboardEvent } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { FEED_ROUTES } from '../../lib/feed-routes';
import { VIEWER_CONTENT } from '../backdrop-close';
import { ON_DARK_FOCUS, ScreenButton, SoundButton } from './reel-controls';
import type { ReelsTab } from './reel-data';

const TABS: readonly ReelsTab[] = ['forYou', 'partners'];

function tabHref(tab: ReelsTab) {
  return tab === 'partners' ? FEED_ROUTES.partnerReels : FEED_ROUTES.reels;
}

type ReelsTopBarProps = {
  tab: ReelsTab;
  /** The list the tabs control. */
  panelId: string;
  onClose: () => void;
  /** Sound sits in the bar on phones once reels are playing. */
  hasSound: boolean;
  className?: string;
};

/**
 * Top of the Reels page: "Reels | Partners" in a dark pill in the middle. Phones and
 * tablets: Back on the left (phones also have sound on the right). Desktop: a close X on
 * the right. Over the reel on phones, above it on wider screens.
 */
export function ReelsTopBar({ tab, panelId, onClose, hasSound, className }: ReelsTopBarProps) {
  const t = useTranslations('Feed.Reels');
  const router = useRouter();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const select = (next: ReelsTab) => {
    if (next !== tab) router.replace(tabHref(next), { scroll: false });
  };

  const onTabKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    event.stopPropagation();
    const next = TABS[(TABS.indexOf(tab) + 1) % TABS.length] ?? 'forYou';
    tabRefs.current[TABS.indexOf(next)]?.focus();
    select(next);
  };

  return (
    <header
      {...VIEWER_CONTENT}
      className={cn(
        'absolute inset-x-0 top-0 z-20 flex h-[62px] shrink-0 items-center px-2 md:relative lg:px-8',
        className,
      )}
    >
      <ScreenButton label={t('back')} onClick={onClose} className="size-11 lg:hidden">
        <ShellIcon name="chev-left" size={24} />
      </ScreenButton>
      <div
        role="tablist"
        aria-label={t('tabsLabel')}
        onKeyDown={onTabKeyDown}
        className="absolute top-[33px] left-1/2 flex -translate-x-1/2 -translate-y-1/2 gap-1 rounded-full bg-black/45 p-1 backdrop-blur-sm md:bg-black/60 lg:top-1/2"
      >
        {TABS.map((entry, index) => {
          const isSelected = entry === tab;
          return (
            <button
              key={entry}
              ref={(element) => {
                tabRefs.current[index] = element;
              }}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={isSelected ? panelId : undefined}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => select(entry)}
              className={cn(
                'h-[30px] cursor-pointer rounded-full px-4 text-body-sm font-medium transition-[background-color,color] duration-200 ease-out',
                isSelected ? 'bg-white text-[#0f172a]' : 'text-white hover:bg-white/10',
                ON_DARK_FOCUS,
              )}
            >
              {entry === 'forYou' ? t('forYou') : t('partners')}
            </button>
          );
        })}
      </div>
      {hasSound ? <SoundButton isPlain className="ml-auto size-10 bg-black/35 md:hidden" /> : null}
      <ScreenButton
        label={t('close')}
        onClick={onClose}
        className="absolute top-7 right-10 hidden size-[52px] lg:grid"
      >
        <ShellIcon name="x" size={24} />
      </ScreenButton>
    </header>
  );
}
