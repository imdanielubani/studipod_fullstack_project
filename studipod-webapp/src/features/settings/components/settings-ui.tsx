'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import { SAMPLE_DELAY_MS, SAVE_ERROR_REFERENCE } from '../lib/sample-settings';
import { useSettingsPanel } from './settings-panel';

type SettingsCardProps = {
  title?: ReactNode;
  subtitle?: ReactNode;
  /** Heading id, for a form or list labelled by the card's title. */
  titleId?: string;
  /** Right of the heading, e.g. "Log out everywhere else". */
  aside?: ReactNode;
  tone?: 'default' | 'danger' | 'brand';
  /**
   * Phones show the fields straight on the page, under the top bar that already names it
   * (Personal information, Location): no frame and no heading.
   */
  isPlainOnPhone?: boolean;
  /** Show the heading even when it repeats the page's name (Profile's "Profile" section). */
  keepTitle?: boolean;
  className?: string;
  children?: ReactNode;
};

/**
 * Settings card (design "Settings main" cards): white, 1px border, radius 16, 20px padding
 * and 16px gaps, a 16/24 semibold title over a 13/18 grey subtitle. Inside a setting's
 * panel on tablet and desktop it is one of the panel's rows instead (24px sides, a hairline
 * under it), and a heading that only repeats the page's name is left to screen readers.
 */
export function SettingsCard({
  title,
  subtitle,
  titleId,
  aside,
  tone = 'default',
  isPlainOnPhone = false,
  keepTitle = false,
  className,
  children,
}: SettingsCardProps) {
  const panel = useSettingsPanel();
  const isInPanel = panel !== null;
  const repeatsPage = !keepTitle && isInPanel && typeof title === 'string' && title === panel.title;
  return (
    <section
      aria-labelledby={title ? titleId : undefined}
      data-settings-row={isInPanel ? '' : undefined}
      className={cn(
        'flex w-full flex-col gap-4 rounded-2xl border p-4 md:p-5',
        tone === 'danger' && 'border-danger-subtle bg-surface',
        tone === 'brand' && 'border-line-brand bg-brand-soft',
        tone === 'default' && 'border-line bg-surface',
        isPlainOnPhone && 'max-md:rounded-none max-md:border-0 max-md:bg-transparent max-md:p-0',
        isInPanel &&
          'md:rounded-none md:border-0 md:border-b md:border-line md:px-6 md:py-5 md:last:border-b-0',
        isInPanel && tone !== 'brand' && 'md:bg-surface',
        className,
      )}
    >
      {title || aside ? (
        <div
          className={cn(
            'flex items-start gap-3',
            isPlainOnPhone && 'max-md:sr-only',
            repeatsPage && 'sr-only',
          )}
        >
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            {title ? (
              <h2
                id={titleId}
                className={cn(
                  'text-h4 font-semibold',
                  tone === 'danger' ? 'text-danger-fg' : 'text-fg',
                )}
              >
                {title}
              </h2>
            ) : null}
            {subtitle ? <p className="text-body-sm text-fg-secondary">{subtitle}</p> : null}
          </div>
          {aside}
        </div>
      ) : null}
      {children}
    </section>
  );
}

const BADGE_TONES = {
  success: 'bg-success-bg text-success-fg',
  brand: 'bg-brand-soft text-link',
  warning: 'bg-warning-bg text-warning-fg',
  neutral: 'bg-neutral-bg text-fg-secondary',
  danger: 'bg-danger-bg text-danger-fg',
} as const;

/** Small pill: "Verified", "Main", "This device", "Auto", "Recommended". */
export function Pill({
  tone,
  icon,
  children,
  className,
}: {
  tone: keyof typeof BADGE_TONES;
  icon?: ShellIconName;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 animate-fade-in items-center gap-1 rounded-full px-2 py-0.5 text-caption font-medium whitespace-nowrap',
        BADGE_TONES[tone],
        className,
      )}
    >
      {icon ? <ShellIcon name={icon} size={12} /> : null}
      {children}
    </span>
  );
}

const NOTE_TONES = {
  info: { box: 'bg-info-bg text-fg', icon: 'text-icon-brand' },
  brand: { box: 'bg-brand-soft text-fg', icon: 'text-icon-brand' },
  warning: { box: 'bg-warning-bg text-fg', icon: 'text-icon-warning' },
  success: { box: 'bg-success-bg text-fg', icon: 'text-icon-success' },
  neutral: { box: 'bg-subtle text-fg', icon: 'text-icon' },
} as const;

/** Tinted note with an icon (radius 8, 12px padding): the timezone and grace-period notes. */
export function Note({
  tone,
  icon,
  title,
  children,
  action,
  className,
}: {
  tone: keyof typeof NOTE_TONES;
  icon: ShellIconName;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const styles = NOTE_TONES[tone];
  return (
    <div
      className={cn(
        'flex animate-enter items-start gap-2.5 rounded-lg px-3 py-2.5 text-body-sm',
        styles.box,
        className,
      )}
    >
      <ShellIcon name={icon} size={16} className={cn('mt-px', styles.icon)} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {title ? <p className="text-body-md font-medium text-fg">{title}</p> : null}
        {children ? (
          <div className={title ? 'text-fg-secondary' : undefined}>{children}</div>
        ) : null}
      </div>
      {action}
    </div>
  );
}

/** One row in a card: a title with a grey line under it, and its action on the right. */
export function SettingRow({
  title,
  description,
  leading,
  action,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  leading?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      {leading}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-body-md font-medium text-fg">{title}</p>
        {description ? <p className="text-body-sm text-fg-secondary">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

/** Grey helper line under a field (12/16). */
export function Hint({
  id,
  children,
  className,
}: {
  id?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <p id={id} className={cn('text-caption text-fg-secondary', className)}>
      {children}
    </p>
  );
}

/** Text-only action, as in "Log out" or "Change state or region". */
export function TextButton({
  tone = 'link',
  className,
  ...props
}: React.ComponentProps<'button'> & { tone?: 'link' | 'danger' }) {
  return (
    <button
      type="button"
      className={cn(
        'shrink-0 cursor-pointer rounded-sm text-body-sm font-medium hover:underline',
        'focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
        tone === 'danger' ? 'text-danger-fg' : 'text-link',
        className,
      )}
      {...props}
    />
  );
}

type FormActionsProps = {
  onCancel: () => void;
  isSaving: boolean;
  /** Nothing changed yet: both buttons are off. */
  isPristine?: boolean;
  /**
   * `inCard`: the footer of the card it sits in (Profile). Tablet and desktop: full width
   * under a hairline; phones: both buttons at the card's foot instead of the sticky Save.
   * `cardFooter`: the foot of a card that fills the page on desktop, under a hairline
   * (Personal information); phones keep the sticky Save.
   */
  placement?: 'page' | 'inCard' | 'cardFooter';
};

/**
 * Cancel and Save changes, right-aligned on tablet and desktop. Phones: a full-width Save
 * pinned to the bottom edge while the form scrolls (Cancel is Back in the top bar).
 */
export function FormActions({
  onCancel,
  isSaving,
  isPristine = false,
  placement = 'page',
}: FormActionsProps) {
  const t = useTranslations('Settings.Common');
  const isInPanel = useSettingsPanel() !== null;
  const isInCard = placement === 'inCard';
  const isCardFooter = placement === 'cardFooter';
  return (
    <div
      className={cn(
        'flex justify-end gap-3',
        // Desktop: along the foot of a card that fills the page, under a hairline.
        isCardFooter &&
          'md:pt-1 xl:-mx-6 xl:mt-auto xl:-mb-5 xl:border-t xl:border-line xl:px-6 xl:pt-4 xl:pb-5',
        isInCard
          ? // The card's padding is 20px on phones and 20/24px in a panel: the footer spans it.
            'pt-1 md:-mx-6 md:-mb-5 md:border-t md:border-line md:px-6 md:pt-4 md:pb-5'
          : cn(
              // In a panel: the panel's 24px sides, at the foot of the setting.
              isInPanel && !isCardFooter && 'md:px-6 md:py-5',
              'max-md:sticky max-md:bottom-0 max-md:z-10 max-md:-mx-4 max-md:mt-2 max-md:bg-canvas max-md:px-4 max-md:pt-3 max-md:pb-[max(16px,env(safe-area-inset-bottom))]',
            ),
      )}
    >
      <Button
        variant="secondary"
        size="md"
        onClick={onCancel}
        disabled={isSaving || isPristine}
        className={isInCard ? undefined : 'max-md:hidden'}
      >
        {t('cancel')}
      </Button>
      <Button
        type="submit"
        size="md"
        isLoading={isSaving}
        loadingLabel={t('saving')}
        className={isInCard ? undefined : 'max-md:h-12 max-md:w-full'}
      >
        {t('save')}
      </Button>
    </div>
  );
}

/** "We couldn’t save your changes" banner with Try again (design "couldn’t save (error)"). */
export function SaveErrorBanner({
  onRetry,
  isRetrying,
  reference = SAVE_ERROR_REFERENCE,
}: {
  onRetry: () => void;
  isRetrying: boolean;
  /** The design's sample reference; null where a real save failed (there is none to show). */
  reference?: string | null;
}) {
  const t = useTranslations('Settings.Common');
  const isInPanel = useSettingsPanel() !== null;
  return (
    <div
      role="alert"
      className={cn(
        'flex animate-enter flex-col gap-3 rounded-xl border border-danger-subtle bg-danger-bg px-4 py-3 sm:flex-row sm:items-center',
        isInPanel && 'md:mx-6 md:mt-5',
      )}
    >
      <ShellIcon name="alert" size={20} className="shrink-0 text-icon-danger max-sm:hidden" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-body-md font-medium text-danger-fg">{t('errorTitle')}</p>
        <p className="text-body-sm text-fg">
          {reference ? t('errorBody', { reference }) : t('errorBodyPlain')}
        </p>
      </div>
      <Button size="md" onClick={onRetry} isLoading={isRetrying} className="gap-1.5">
        {isRetrying ? null : <ShellIcon name="refresh" size={16} />}
        {t('retry')}
      </Button>
    </div>
  );
}

/** Success toast from the design, with the shared close label. */
export function useSettingsToast() {
  const t = useTranslations('Settings.Common');
  return (id: string, title: string, description?: string) =>
    notify.success({ id, title, description, dismissLabel: t('dismiss') });
}

/**
 * A sample request: busy for a moment, then done (or failed, for the `error` preview).
 * Nothing leaves the browser. A pending request is dropped if the page goes away.
 */
export function useSampleRequest() {
  const [isBusy, setIsBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const run = (onDone: () => void) => {
    if (timer.current) clearTimeout(timer.current);
    setIsBusy(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setIsBusy(false);
      onDone();
    }, SAMPLE_DELAY_MS);
  };

  return { isBusy, run };
}

/**
 * Save flow shared by the Settings forms: the sample save, the error preview's first
 * failure with Try again, and the "Changes saved" toast.
 */
export function useSaveFlow({
  shouldFailFirst,
  onSaved,
}: {
  shouldFailFirst: boolean;
  onSaved: () => void;
}) {
  const t = useTranslations('Settings.Common');
  const toast = useSettingsToast();
  const { isBusy, run } = useSampleRequest();
  const [hasFailed, setHasFailed] = useState(false);
  const [isError, setIsError] = useState(false);

  const save = () =>
    run(() => {
      if (shouldFailFirst && !hasFailed) {
        setHasFailed(true);
        setIsError(true);
        return;
      }
      setIsError(false);
      onSaved();
      toast('settings-saved', t('savedTitle'), t('savedBody'));
    });

  return { isSaving: isBusy, isError, save };
}

/** Skeleton for a Settings page while it loads (design "Settings — loading"): three blocks. */
export function SettingsSkeleton() {
  const t = useTranslations('Settings.Common');
  return (
    <div role="status" aria-busy="true" className="flex animate-fade-in flex-col gap-4">
      <span className="sr-only">{t('loading')}</span>
      {['h-[220px]', 'h-[180px]', 'h-[120px]'].map((height) => (
        <span
          key={height}
          aria-hidden
          className={cn('block w-full rounded-2xl bg-subtle motion-safe:animate-pulse', height)}
        />
      ))}
    </div>
  );
}
