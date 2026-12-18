'use client';

import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';

import { ShellIcon, type ShellIconName } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

export type ProfileTab<TId extends string> = { id: TId; label: string; icon: ShellIconName };

type ProfileTabsProps<TId extends string> = {
  tabs: readonly ProfileTab<TId>[];
  active: TId;
  onChange: (tab: TId) => void;
  /** Ties each tab to the panel: `${baseId}-tab-${id}` and `${baseId}-panel`. */
  baseId: string;
  label: string;
};

/**
 * Posts, Saved and About (design "Profile tabs"): 11px capitals with an icon, centred, 28px
 * apart on phones, 40px on tablets and 60px on desktops. The dark line above the chosen tab is
 * as wide as its label and slides to the next one over 200ms. Arrow keys, Home and End move
 * between tabs.
 */
export function ProfileTabs<TId extends string>({
  tabs,
  active,
  onChange,
  baseId,
  label,
}: ProfileTabsProps<TId>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeIndex = Math.max(
    tabs.findIndex((tab) => tab.id === active),
    0,
  );

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    const edge = { Home: 0, End: tabs.length - 1 }[event.key];
    if (step === undefined && edge === undefined) return;
    event.preventDefault();
    const next = edge ?? (index + (step ?? 0) + tabs.length) % tabs.length;
    const tab = tabs[next];
    if (!tab) return;
    onChange(tab.id);
    refs.current[next]?.focus();
  };

  // The line follows the chosen tab's width and position (and the window's size).
  const lineRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const place = () => {
      const tab = refs.current[activeIndex];
      const line = lineRef.current;
      if (!tab || !line) return;
      line.style.width = `${tab.offsetWidth}px`;
      line.style.transform = `translateX(${tab.offsetLeft}px)`;
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [activeIndex, tabs.length]);

  return (
    <div className="border-t border-line">
      <div
        role="tablist"
        aria-label={label}
        className="relative -mt-px flex justify-center gap-7 md:gap-10 lg:gap-[60px]"
      >
        <span
          ref={lineRef}
          aria-hidden
          className="absolute top-0 left-0 h-px bg-fg transition-[transform,width] duration-200 ease-out motion-reduce:transition-none"
        />
        {tabs.map((tab, index) => {
          const isActive = tab.id === active;
          return (
            <button
              key={tab.id}
              ref={(node) => {
                refs.current[index] = node;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${tab.id}`}
              aria-selected={isActive}
              aria-controls={`${baseId}-panel`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onChange(tab.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={cn(
                'flex h-[50px] cursor-pointer items-center justify-center gap-1.5 text-[11px] leading-4 font-semibold tracking-[0.08em] uppercase',
                'transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none motion-reduce:transition-none',
                isActive ? 'text-fg' : 'text-fg-secondary hover:text-fg',
              )}
            >
              <ShellIcon name={tab.icon} size={14} />
              {tab.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
