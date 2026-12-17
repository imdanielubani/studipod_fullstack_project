'use client';

import type { ReactNode } from 'react';
import { toast as sonner, Toaster as SonnerToaster } from 'sonner';

import { ShellIcon, type ShellIconName } from '@/components/ui/icon';

export type ToastTone = 'success' | 'danger' | 'warning' | 'info';

export type ToastAction = { label: string; onClick: () => void };

type ToastContent = {
  title: ReactNode;
  description?: ReactNode;
  /** Showing a toast with the same id replaces the previous one. */
  id?: string;
  /** Accessible name of the close button. */
  dismissLabel: string;
  /** A link under the text that undoes or follows up ("Undo", "Try again"); it closes the toast. */
  action?: ToastAction;
  /** A second link beside the first ("Reset password" next to "Log in"). */
  secondaryAction?: ToastAction;
  /** Overrides the tone's icon, e.g. "wifi-off" for no connection. */
  icon?: ShellIconName;
  /**
   * Runs when the toast leaves: timed out, closed or swiped away, or after its action. May
   * run more than once, so make it safe to repeat ("Undo" toasts send their delete here).
   */
  onClose?: () => void;
  /** Overrides the tone's time on screen, e.g. 8 seconds for a toast with Undo. */
  durationMs?: number;
};

/**
 * How long each kind stays before it leaves on its own. Problems stay longer so there is
 * time to read them; hovering or focusing a toast pauses the timer.
 */
export const TOAST_DURATION_MS: Readonly<Record<ToastTone, number>> = {
  success: 5_000,
  info: 6_000,
  warning: 8_000,
  danger: 8_000,
};

const TONE_ICONS: Readonly<Record<ToastTone, { icon: ShellIconName; colour: string }>> = {
  success: { icon: 'check-circle', colour: 'text-icon-success' },
  danger: { icon: 'alert', colour: 'text-icon-danger' },
  warning: { icon: 'clock', colour: 'text-icon-warning' },
  info: { icon: 'info', colour: 'text-info-fg' },
};

type ToastCardProps = Omit<ToastContent, 'id' | 'onClose'> & {
  tone: ToastTone;
  onDismiss: () => void;
};

const ACTION_CLASS =
  'w-fit cursor-pointer rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none';

/**
 * Toast from the design: 380px, white, 1px border, radius 12, 12px by 16px padding, large
 * elevation, a tone icon (green check, red alert, amber clock, blue info), 14/20 title,
 * 13/18 body, close icon. Problems are announced straight away, the rest politely.
 */
function ToastCard({
  tone,
  title,
  description,
  dismissLabel,
  action,
  secondaryAction,
  icon,
  onDismiss,
}: ToastCardProps) {
  const isUrgent = tone === 'danger' || tone === 'warning';
  const styles = TONE_ICONS[tone];
  const actions = [action, secondaryAction].filter((item): item is ToastAction => !!item);

  return (
    <div
      role={isUrgent ? 'alert' : 'status'}
      aria-live={isUrgent ? 'assertive' : 'polite'}
      className="flex w-full items-start gap-3 rounded-lg border border-line bg-surface px-4 py-3 shadow-elevation-lg md:w-[380px]"
    >
      <ShellIcon name={icon ?? styles.icon} size={20} className={styles.colour} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-body-md font-medium text-fg">{title}</p>
        {description ? <p className="text-body-sm text-fg-secondary">{description}</p> : null}
        {actions.length > 0 ? (
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {actions.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  item.onClick();
                  onDismiss();
                }}
                className={ACTION_CLASS}
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={dismissLabel}
        className="-m-1 grid size-6 shrink-0 cursor-pointer place-items-center rounded-sm text-fg-tertiary focus-visible:shadow-focus focus-visible:outline-none"
      >
        <ShellIcon name="x" size={16} />
      </button>
    </div>
  );
}

function show(tone: ToastTone, { id, onClose, durationMs, ...content }: ToastContent) {
  return sonner.custom(
    (toastId) => <ToastCard tone={tone} {...content} onDismiss={() => sonner.dismiss(toastId)} />,
    {
      id,
      duration: durationMs ?? TOAST_DURATION_MS[tone],
      onAutoClose: onClose,
      onDismiss: onClose,
    },
  );
}

/**
 * Short-lived messages that leave on their own: confirmations, and problems that need no
 * more than a glance and maybe one step (wrong password, no connection). Use an inline
 * Alert for anything the candidate must deal with before going on.
 */
export const notify = {
  success: (content: ToastContent) => show('success', content),
  error: (content: ToastContent) => show('danger', content),
  warning: (content: ToastContent) => show('warning', content),
  info: (content: ToastContent) => show('info', content),
  dismiss: (id?: string | number) => sonner.dismiss(id),
};

/** Toast viewport: top-right, 32px from the edges on tablet and desktop, 16px on phones. */
export function Toaster() {
  return (
    <SonnerToaster
      position="top-right"
      offset={32}
      mobileOffset={16}
      visibleToasts={3}
      gap={12}
      toastOptions={{ unstyled: true, className: 'w-full md:w-[380px]' }}
    />
  );
}
