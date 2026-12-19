'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { ShellIcon, type ShellIconName } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { FEED_ROUTES } from '../../lib/feed-routes';
import { useFeedUi } from '../../lib/feed-ui-store';
import { useStoryUi } from '../../lib/story-ui-store';
import { useIsClient } from '../reels/reel-hooks';

type QuickMenuProps = {
  /** Open on arrival (the `quickMenu` preview). */
  isInitiallyOpen?: boolean;
  /** Posting is closed for now: creating a post, reel or story explains why instead. */
  onPostingBlocked: (() => void) | null;
};

const OPTION_BUTTON =
  'grid size-12 shrink-0 place-items-center rounded-full bg-surface text-icon-brand shadow-[0_4px_12px_0_rgb(15_23_41/0.14)] transition-transform duration-150 ease-out group-hover:scale-105 group-active:scale-95';
const OPTION_LABEL =
  'rounded-lg bg-surface px-3 py-1.5 text-[13px] leading-[18px] font-medium whitespace-nowrap text-fg shadow-[0_4px_12px_0_rgb(15_23_41/0.14)]';
const OPTION_ROW =
  'group flex cursor-pointer items-center justify-end gap-3 rounded-full focus-visible:outline-none [&:focus-visible>span:last-child]:shadow-focus';

function OptionContent({
  icon,
  label,
  isDimmed,
}: {
  icon: ShellIconName;
  label: string;
  isDimmed?: boolean;
}) {
  return (
    <>
      <span className={cn(OPTION_LABEL, isDimmed && 'text-fg-tertiary')}>{label}</span>
      <span className={cn(OPTION_BUTTON, isDimmed && 'text-fg-tertiary')}>
        <ShellIcon name={icon} size={22} />
      </span>
    </>
  );
}

function Option({ children }: { children: ReactNode }) {
  return <li className="flex justify-end">{children}</li>;
}

/**
 * The floating Quick button (design "Feed/Quick button", 56px, bottom right; on phones above
 * the tab bar). It turns into an X and opens six shortcuts over a light scrim: Create post,
 * Create reel, Add to your story, Watch reels, Suggested for you and My profile. Escape, a tap
 * outside or choosing one closes it, and focus goes back to the button.
 */
export function QuickMenu({ isInitiallyOpen = false, onPostingBlocked }: QuickMenuProps) {
  const t = useTranslations('Feed.Quick');
  const openOverlay = useFeedUi((state) => state.open);
  const openStoryCreate = useStoryUi((state) => state.openCreate);
  const [isOpen, setIsOpen] = useState(isInitiallyOpen);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const menuId = useId();
  const isClient = useIsClient();

  const close = (returnFocus = true) => {
    setIsOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  };

  useEffect(() => {
    if (!isOpen) return undefined;
    listRef.current?.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setIsOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const compose = (mode: 'post' | 'reel') => {
    close(false);
    if (onPostingBlocked) onPostingBlocked();
    else openOverlay({ kind: 'composer', mode });
  };

  const createStory = () => {
    close(false);
    if (onPostingBlocked) onPostingBlocked();
    else openStoryCreate();
  };

  const links: readonly { href: Route; icon: ShellIconName; label: string }[] = [
    { href: FEED_ROUTES.reels, icon: 'video', label: t('watchReels') },
    { href: FEED_ROUTES.suggested, icon: 'users', label: t('suggested') },
    { href: FEED_ROUTES.myProfile, icon: 'settings', label: t('myProfile') },
  ];

  if (!isClient) return null;

  // On the page itself, not inside the content column: the column is its own layer, so a scrim
  // drawn there would stop at its edges and leave the side menu and top bar uncovered.
  return createPortal(
    <>
      {isOpen ? (
        <div
          aria-hidden
          onClick={() => close()}
          className="fixed inset-0 z-50 bg-[rgb(15_23_41/0.21)]"
        />
      ) : null}
      <div className="fixed right-4 bottom-[calc(88px+env(safe-area-inset-bottom))] z-50 flex flex-col items-end gap-4 md:right-8 md:bottom-8">
        {isOpen ? (
          <ul
            ref={listRef}
            id={menuId}
            aria-label={t('menuLabel')}
            className="flex enter-stagger flex-col items-end gap-3 pr-1"
          >
            <Option>
              <button
                type="button"
                onClick={() => compose('post')}
                aria-haspopup="dialog"
                className={OPTION_ROW}
              >
                <OptionContent icon="image" label={t('createPost')} isDimmed={!!onPostingBlocked} />
              </button>
            </Option>
            <Option>
              <button
                type="button"
                onClick={() => compose('reel')}
                aria-haspopup="dialog"
                className={OPTION_ROW}
              >
                <OptionContent icon="plus" label={t('createReel')} isDimmed={!!onPostingBlocked} />
              </button>
            </Option>
            <Option>
              <button
                type="button"
                onClick={createStory}
                aria-haspopup="dialog"
                className={OPTION_ROW}
              >
                <OptionContent
                  icon="story"
                  label={t('createStory')}
                  isDimmed={!!onPostingBlocked}
                />
              </button>
            </Option>
            {links.map((link) => (
              <Option key={link.href}>
                <Link href={link.href} onClick={() => close(false)} className={OPTION_ROW}>
                  <OptionContent icon={link.icon} label={link.label} />
                </Link>
              </Option>
            ))}
          </ul>
        ) : null}
        <button
          ref={buttonRef}
          type="button"
          aria-label={isOpen ? t('close') : t('open')}
          aria-expanded={isOpen}
          aria-controls={isOpen ? menuId : undefined}
          onClick={() => (isOpen ? close() : setIsOpen(true))}
          className="grid size-14 cursor-pointer place-items-center rounded-full bg-action-primary text-white shadow-elevation-lg transition-[background-color,transform] duration-150 ease-out hover:bg-action-hover focus-visible:shadow-focus focus-visible:outline-none active:scale-95"
        >
          <span
            key={String(isOpen)}
            aria-hidden
            className="grid animate-in place-items-center animation-duration-200 spin-in-45"
          >
            <ShellIcon name={isOpen ? 'x' : 'users'} size={24} />
          </span>
        </button>
      </div>
    </>,
    document.body,
  );
}
