'use client';

import { TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { useId, type FormEvent, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { cn } from '@/lib/utils';

export type DialogTone = 'brand' | 'warning' | 'danger';

const ICON_TONES: Record<DialogTone, string> = {
  brand: 'bg-brand-soft text-icon-brand',
  warning: 'bg-warning-bg text-icon-warning',
  danger: 'bg-danger-bg text-icon-danger',
};

type DialogFrameProps = {
  open: boolean;
  onClose: () => void;
  icon: LucideIcon;
  tone?: DialogTone;
  title: string;
  description?: ReactNode;
  /** Form dialogs submit with Enter; confirmations pass undefined. */
  onSubmit?: () => void;
  isAlert?: boolean;
  children?: ReactNode;
  footer: ReactNode;
};

/**
 * Catalogue popup: icon, title, explanation, body and a footer on a tinted bar.
 * Fades and scales in; on phones it is a bottom sheet that slides up.
 */
export function DialogFrame({
  open,
  onClose,
  icon: Icon,
  tone = 'brand',
  title,
  description,
  onSubmit,
  isAlert = false,
  children,
  footer,
}: DialogFrameProps) {
  const titleId = useId();
  const descriptionId = useId();
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit?.();
  };
  const content = (
    <>
      <div className="flex items-start gap-4 px-6 pt-6 pb-4">
        <span
          aria-hidden
          className={cn('grid size-10 shrink-0 place-items-center rounded-full', ICON_TONES[tone])}
        >
          <Icon className="size-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id={titleId} className="text-h3 font-semibold text-fg">
            {title}
          </h2>
          {description ? (
            <p id={descriptionId} className="text-body-md text-fg-secondary">
              {description}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mt-1 -mr-2 grid size-8 shrink-0 place-items-center rounded-md text-icon hover:bg-subtle hover:text-icon-strong focus-visible:shadow-focus focus-visible:outline-none"
        >
          <X aria-hidden className="size-[18px]" />
        </button>
      </div>
      {children ? <div className="flex flex-col gap-4 px-6 pb-6">{children}</div> : null}
      <div className="flex gap-3 rounded-b-xl border-t border-line bg-canvas px-6 py-4 sm:justify-end [&>*]:flex-1 sm:[&>*]:flex-none">
        {footer}
      </div>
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
        'max-w-[520px] p-0',
        'max-sm:mt-auto max-sm:mb-0 max-sm:w-full max-sm:max-w-full max-sm:rounded-b-none',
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

/** "What will happen" / "Who this affects" box. */
export function EffectList({
  title,
  items,
  tone = 'neutral',
}: {
  title: string;
  items: ReadonlyArray<ReactNode>;
  tone?: 'neutral' | 'warning' | 'brand';
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-2 rounded-lg p-4',
        tone === 'warning' ? 'bg-warning-bg' : tone === 'brand' ? 'bg-brand-soft' : 'bg-canvas',
      )}
    >
      <p className="text-overline font-semibold text-fg-secondary uppercase">{title}</p>
      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-body-md text-fg">
        {items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

/** Plain lines under an overline (the request summary in request dialogs). */
export function SummaryBox({ title, lines }: { title: string; lines: ReadonlyArray<string> }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-brand-soft p-4">
      <p className="text-overline font-semibold text-fg-secondary uppercase">{title}</p>
      {lines.map((line) => (
        <p key={line} className="text-body-md text-fg">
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
            className="max-sm:order-first"
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {effects && effects.length > 0 ? (
        <EffectList title="What will happen" items={effects} />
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
      icon={TriangleAlert}
      tone="warning"
      title={title}
      description={description}
      isAlert
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          {actionLabel && onAction ? (
            <Button onClick={onAction} className="max-sm:order-first">
              {actionLabel}
            </Button>
          ) : null}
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
        className="max-sm:order-first"
      >
        {submitLabel}
      </Button>
    </>
  );
}
