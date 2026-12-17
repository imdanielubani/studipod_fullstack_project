'use client';

import { createContext, useContext, type ReactNode } from 'react';

import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import type { SettingsTone } from '../lib/sections';

/** Each tone's badge: a tinted square with the icon in the matching colour. */
export const TONE_BADGE: Record<SettingsTone, string> = {
  brand: 'bg-brand-soft text-icon-brand',
  neutral: 'bg-subtle text-fg-secondary',
  success: 'bg-success-bg text-icon-success',
  warning: 'bg-warning-bg text-icon-warning',
  accent: 'bg-[var(--color-brand-accent-soft)] text-icon-accent',
  danger: 'bg-danger-bg text-icon-danger',
};

const BADGE_SIZES = {
  /** Side menu rows (30px, 17px icon). */
  sm: { box: 'size-[30px] rounded-[9px]', icon: 17 },
  /** Phone list rows and the home's notices (36px, 20px icon). */
  md: { box: 'size-9 rounded-[10px]', icon: 20 },
  /** Home tiles and notices (44px, 22px icon). */
  lg: { box: 'size-11 rounded-xl', icon: 22 },
  /** A setting's banner (48px, 26px icon). */
  xl: { box: 'size-12 rounded-[13px]', icon: 26 },
} as const;

/** A coloured square holding a setting's icon. Decorative: its row names the setting. */
export function ToneBadge({
  icon,
  tone,
  size,
  className,
}: {
  icon: ShellIconName;
  tone: SettingsTone;
  size: keyof typeof BADGE_SIZES;
  className?: string;
}) {
  const { box, icon: iconSize } = BADGE_SIZES[size];
  return (
    <span
      aria-hidden
      className={cn('grid shrink-0 place-items-center', box, TONE_BADGE[tone], className)}
    >
      <ShellIcon name={icon} size={iconSize} />
    </span>
  );
}

type PanelContextValue = { title: string };

const PanelContext = createContext<PanelContextValue | null>(null);

/** Inside a setting's panel, cards become its rows (and one named like the page hides its heading). */
export function useSettingsPanel(): PanelContextValue | null {
  return useContext(PanelContext);
}

type SettingsPanelProps = {
  title: string;
  subtitle: string;
  icon: ShellIconName;
  tone: SettingsTone;
  children: ReactNode;
};

/**
 * One setting's page (design "Section card"). Tablet and desktop: a white card, radius 20,
 * with a grey banner (its icon, name and what it's for) over rows split by hairlines.
 * Phones: the banner is its own card and the rows stay separate cards below it.
 */
export function SettingsPanel({ title, subtitle, icon, tone, children }: SettingsPanelProps) {
  return (
    <PanelContext.Provider value={{ title }}>
      {/* flex-auto, not flex-1: the card starts at its content's height and only grows to fill
          the window, so a long setting overflows the pane and scrolls instead of being clipped. */}
      <div className="flex min-w-0 flex-auto animate-enter flex-col gap-4 md:gap-0 md:overflow-hidden md:rounded-[20px] md:border md:border-line md:bg-surface">
        <header className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 md:gap-4 md:rounded-none md:border-0 md:border-b md:bg-canvas md:p-6">
          <ToneBadge
            icon={icon}
            tone={tone}
            size="xl"
            className="max-md:size-11 max-md:rounded-xl"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <h2 className="text-body-md font-semibold text-fg md:text-h3">{title}</h2>
            <p className="text-body-sm text-fg-secondary">{subtitle}</p>
          </div>
        </header>
        <div className="flex flex-col gap-4 md:gap-0 xl:flex-1">{children}</div>
      </div>
    </PanelContext.Provider>
  );
}

/**
 * Anything in a panel that isn't a card (an alert, a note, the Save and Cancel buttons):
 * given the rows' side padding on tablet and desktop, as it is on phones.
 */
export function PanelBlock({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('md:px-6 md:py-4', className)}>{children}</div>;
}
