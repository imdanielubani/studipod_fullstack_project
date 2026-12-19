import type { ReactNode, Ref } from 'react';

import { ShellIcon, type ShellIconName } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

/** The title's text: the same on every page, and for toolbars that hold their own title. */
export const PAGE_TITLE = 'text-h1 font-bold text-balance break-words text-fg focus:outline-none';

/** Title, then description, then actions: each rises a beat after the one before. */
const RISE = 'animate-rise motion-reduce:animate-none';
const RISE_SECOND = cn(RISE, '[animation-delay:40ms]');
const RISE_THIRD = cn(RISE, '[animation-delay:80ms]');

type PageIntroProps = {
  title: ReactNode;
  /** The line under the title on tablets and desktops. */
  description?: ReactNode;
  /**
   * Phones show only what they need: the top bar already names the page, so the title is
   * kept for screen readers. A page with something worth saying on phones (an unread
   * count, a shorter line) passes it here; otherwise phones show no text at all.
   */
  phoneDescription?: ReactNode;
  /** Shows the description itself on phones too (smaller), when it is already short. */
  keepsDescriptionOnPhone?: boolean;
  /** The page's own nav icon, in a tile beside the title (tablets and desktops). */
  icon?: ShellIconName;
  /** Above the title on tablets and desktops: a Back link or a small count. */
  eyebrow?: ReactNode;
  /** Buttons at the right on tablets and desktops. Phones usually have their own (a floating button). */
  actions?: ReactNode;
  /** Keeps the actions on phones too, under the text. */
  hasPhoneActions?: boolean;
  titleId?: string;
  /** For pages that move focus to their heading (filters, paging). */
  titleRef?: Ref<HTMLHeadingElement>;
  /** Lets the heading take focus from script without joining the tab order. */
  isTitleFocusable?: boolean;
  className?: string;
};

/**
 * The heading block at the top of a page: a confident title with the page's icon, a calmer
 * description under it, and the page's actions at the right. One h1 per page.
 *
 * Phones: the title is read out but not shown (the top bar shows it), and the block takes
 * no room unless the page gives a phone description or phone actions.
 */
export function PageIntro({
  title,
  description,
  phoneDescription,
  keepsDescriptionOnPhone = false,
  icon,
  eyebrow,
  actions,
  hasPhoneActions = false,
  titleId,
  titleRef,
  isTitleFocusable = false,
  className,
}: PageIntroProps) {
  const hasPhoneLine = phoneDescription !== undefined && phoneDescription !== null;
  const hasPhoneText = hasPhoneLine || (keepsDescriptionOnPhone && Boolean(description));
  // With nothing to show on phones the block steps aside there, so it adds no gap.
  const phoneContents = hasPhoneText || hasPhoneActions ? null : 'max-md:contents';

  return (
    <header
      data-page-intro
      className={cn('flex shrink-0 flex-col gap-3 md:gap-4', phoneContents, className)}
    >
      {eyebrow ? (
        <div className={cn('flex items-center max-md:hidden', RISE)}>{eyebrow}</div>
      ) : null}
      <div
        className={cn(
          'flex flex-col gap-3 md:flex-row md:items-center md:justify-between md:gap-6',
          phoneContents,
        )}
      >
        <div className={cn('flex min-w-0 items-center gap-4', phoneContents)}>
          {icon ? <PageIntroIcon icon={icon} /> : null}
          <div className={cn('flex min-w-0 flex-col gap-1', phoneContents)}>
            <h1
              id={titleId}
              ref={titleRef}
              tabIndex={isTitleFocusable ? -1 : undefined}
              className={cn(PAGE_TITLE, 'max-md:sr-only', RISE)}
            >
              {title}
            </h1>
            {description ? (
              <p
                className={cn(
                  'max-w-[68ch] text-body-md text-pretty text-fg-secondary',
                  keepsDescriptionOnPhone ? 'max-md:text-body-sm' : 'max-md:hidden',
                  RISE_SECOND,
                )}
              >
                {description}
              </p>
            ) : null}
            {hasPhoneLine ? (
              <p
                className={cn('text-body-sm text-pretty text-fg-secondary md:hidden', RISE_SECOND)}
              >
                {phoneDescription}
              </p>
            ) : null}
          </div>
        </div>
        {actions ? (
          <div
            className={cn(
              'flex shrink-0 flex-wrap items-center gap-3',
              hasPhoneActions ? null : 'max-md:hidden',
              RISE_THIRD,
            )}
          >
            {actions}
          </div>
        ) : null}
      </div>
    </header>
  );
}

/**
 * The page's nav icon in a soft brand tile, beside its title (tablets and desktops only).
 * Exported for pages whose title sits in a toolbar (Calendar). Decorative.
 */
export function PageIntroIcon({ icon }: { icon: ShellIconName }) {
  return (
    <span
      aria-hidden
      data-page-intro-icon={icon}
      className={cn(
        'hidden size-12 shrink-0 place-items-center rounded-xl md:grid',
        'bg-linear-to-br from-brand-soft to-surface text-icon-brand',
        'shadow-elevation-xs ring-1 ring-line-brand ring-inset',
        RISE,
      )}
    >
      <ShellIcon name={icon} size={24} />
    </span>
  );
}
