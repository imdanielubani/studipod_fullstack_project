'use client';

import { CircleAlert, X, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, type FormEvent, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { cn } from '@/lib/utils';

export type DialogTone = 'brand' | 'success' | 'warning' | 'danger' | 'neutral';

const ICON_TONES: Record<DialogTone, string> = {
  brand: 'bg-brand-soft text-icon-brand',
  success: 'bg-success-bg text-icon-success',
  warning: 'bg-warning-bg text-icon-warning',
  danger: 'bg-danger-bg text-icon-danger',
  neutral: 'bg-subtle text-icon-strong',
};

type DialogFrameProps = {
  open: boolean;
  /** Omit for a popup that can't be closed (for example while an import runs). */
  onClose?: () => void;
  icon: LucideIcon;
  /** Extra classes for the icon (for example a spinning loader). */
  iconClassName?: string;
  tone?: DialogTone;
  /**
   * sm: 480px (emailed-code steps); md: 520px; wide: 560px; lg: 720px for popups with a table
   * (16px sides and a grab handle on phones).
   */
  size?: 'sm' | 'md' | 'wide' | 'lg';
  title: ReactNode;
  description?: ReactNode;
  /** Form dialogs submit with Enter; confirmations pass undefined. */
  onSubmit?: () => void;
  isAlert?: boolean;
  children?: ReactNode;
  footer?: ReactNode;
  /** Extra classes for the footer bar (for example equal-width buttons on phones). */
  footerClassName?: string;
};

/**
 * Catalogue popup: icon, title, explanation, body and a footer on a tinted bar
 * with the buttons on the right. Fades and scales in; on phones it is a
 * bottom sheet that slides up. Form popups open with the first field focused.
 */
export function DialogFrame({
  open,
  onClose,
  icon: Icon,
  iconClassName,
  tone = 'brand',
  size = 'md',
  title,
  description,
  onSubmit,
  isAlert = false,
  children,
  footer,
  footerClassName,
}: DialogFrameProps) {
  const titleId = useId();
  const descriptionId = useId();
  const bodyRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const isForm = onSubmit !== undefined;

  // Forms start on their first field; other popups on their title, so the close
  // button doesn't open with a focus ring. Tab then moves through the buttons. On touch
  // screens forms start on the title too, so the keyboard doesn't jump up uninvited.
  useEffect(() => {
    if (!open) return;
    const field =
      isForm && !isTouchScreen()
        ? bodyRef.current?.querySelector<HTMLElement>(
            'input:not([type="hidden"]), select, textarea',
          )
        : null;
    (field ?? headingRef.current)?.focus();
  }, [open, isForm]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit?.();
  };
  const isWide = size === 'lg';
  const sides = isWide ? 'px-4 sm:px-6' : 'px-6';
  const content = (
    <>
      {isWide ? (
        <span
          aria-hidden
          className="mx-auto mt-2 block h-1 w-9 rounded-full bg-line-strong sm:hidden"
        />
      ) : null}
      <div className={cn('flex items-start gap-4 pb-4', sides, isWide ? 'pt-4 sm:pt-6' : 'pt-6')}>
        <span
          aria-hidden
          className={cn('grid size-11 shrink-0 place-items-center rounded-full', ICON_TONES[tone])}
        >
          <Icon className={cn('size-[22px]', iconClassName)} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2
            ref={headingRef}
            id={titleId}
            tabIndex={-1}
            className="text-h3 font-semibold text-fg outline-none"
          >
            {title}
          </h2>
          {description ? (
            <p id={descriptionId} className="text-body-md text-fg-secondary">
              {description}
            </p>
          ) : null}
        </div>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mt-[7px] -mr-2 grid size-8 shrink-0 place-items-center rounded-md text-icon hover:bg-subtle hover:text-icon-strong focus-visible:shadow-focus focus-visible:outline-none"
          >
            <X aria-hidden className="size-[18px]" />
          </button>
        ) : null}
      </div>
      {children ? (
        <div ref={bodyRef} className={cn('flex flex-col gap-4 pb-6', sides)}>
          {children}
        </div>
      ) : null}
      {footer ? (
        <div
          className={cn(
            'flex justify-end gap-3 border-t border-line bg-canvas py-4 sm:rounded-b-xl',
            sides,
            footerClassName,
          )}
        >
          {footer}
        </div>
      ) : null}
    </>
  );

  return (
    <Modal
      open={open}
      labelledBy={titleId}
      describedBy={description ? descriptionId : undefined}
      onDismiss={onClose}
      isAlert={isAlert}
      className={cn(
        { sm: 'max-w-[480px]', md: 'max-w-[520px]', wide: 'max-w-[560px]', lg: 'max-w-[720px]' }[
          size
        ],
        'p-0 backdrop:backdrop-blur-none',
        'max-sm:mt-auto max-sm:mb-0 max-sm:w-full max-sm:max-w-full max-sm:rounded-t-[20px] max-sm:rounded-b-none',
        'max-sm:open:slide-in-from-bottom-8',
      )}
    >
      {onSubmit ? (
        <form noValidate onSubmit={handleSubmit}>
          {content}
        </form>
      ) : (
        content
      )}
    </Modal>
  );
}

const EFFECT_TONES = {
  neutral: 'bg-canvas',
  warning: 'bg-warning-bg',
  danger: 'bg-danger-bg',
  brand: 'bg-brand-soft',
} as const;

/** "What will happen" / "Who this affects" box: an overline and bulleted lines. */
export function EffectList({
  title,
  items,
  tone = 'neutral',
}: {
  title: string;
  items: ReadonlyArray<ReactNode>;
  tone?: keyof typeof EFFECT_TONES;
}) {
  return (
    <div className={cn('flex flex-col gap-2 rounded-lg p-4', EFFECT_TONES[tone])}>
      <p className="text-overline font-semibold text-fg-tertiary uppercase">{title}</p>
      <ul className="flex flex-col gap-2 text-body-sm text-fg">
        {items.map((item, index) => (
          <li key={index} className="flex">
            <span aria-hidden className="w-[15px] shrink-0">
              •
            </span>
            <span className="min-w-0">{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Plain lines under an overline (the request summary in request dialogs).
 * Phones show only the first `phoneLines` lines.
 */
export function SummaryBox({
  title,
  lines,
  phoneLines = lines.length,
}: {
  title: string;
  lines: ReadonlyArray<string>;
  phoneLines?: number;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-brand-soft p-4">
      <p className="text-overline font-semibold text-fg-tertiary uppercase">{title}</p>
      {lines.map((line, index) => (
        <p
          key={line}
          className={cn('text-body-sm text-fg', index >= phoneLines && 'max-md:hidden')}
        >
          {line}
        </p>
      ))}
    </div>
  );
}

type ConfirmDialogProps = {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  isPending: boolean;
  icon: LucideIcon;
  tone?: DialogTone;
  title: string;
  description: ReactNode;
  effects?: ReadonlyArray<ReactNode>;
  confirmLabel: string;
  pendingLabel: string;
  isDestructive?: boolean;
};

/** Confirms a change and lists what it does. */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  isPending,
  icon,
  tone = 'warning',
  title,
  description,
  effects,
  confirmLabel,
  pendingLabel,
  isDestructive = false,
}: ConfirmDialogProps) {
  return (
    <DialogFrame
      open={open}
      onClose={onClose}
      icon={icon}
      tone={tone}
      title={title}
      description={description}
      isAlert
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button
            variant={isDestructive ? 'danger' : 'primary'}
            onClick={onConfirm}
            isLoading={isPending}
            loadingLabel={pendingLabel}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {effects && effects.length > 0 ? (
        <EffectList
          title="What will happen"
          items={effects}
          tone={isDestructive ? 'danger' : 'neutral'}
        />
      ) : null}
    </DialogFrame>
  );
}

/** A delete that can't happen ("You can’t delete Final FRCA"), with an optional way out. */
export function BlockedDialog({
  open,
  onClose,
  title,
  description,
  actionLabel,
  onAction,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <DialogFrame
      open={open}
      onClose={onClose}
      icon={CircleAlert}
      tone="warning"
      title={title}
      description={description}
      isAlert
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          {actionLabel && onAction ? <Button onClick={onAction}>{actionLabel}</Button> : null}
        </>
      }
    />
  );
}

/** Cancel + submit pair for form dialogs. */
export function FormFooter({
  onCancel,
  submitLabel,
  pendingLabel,
  isPending,
  isDestructive = false,
}: {
  onCancel: () => void;
  submitLabel: string;
  pendingLabel: string;
  isPending: boolean;
  isDestructive?: boolean;
}) {
  return (
    <>
      <Button variant="secondary" onClick={onCancel} disabled={isPending}>
        Cancel
      </Button>
      <Button
        type="submit"
        variant={isDestructive ? 'danger' : 'primary'}
        isLoading={isPending}
        loadingLabel={pendingLabel}
      >
        {submitLabel}
      </Button>
    </>
  );
}

/** A phone or tablet: the main pointer is a finger. */
function isTouchScreen(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  );
}
