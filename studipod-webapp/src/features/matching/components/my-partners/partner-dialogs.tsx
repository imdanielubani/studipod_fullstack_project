'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { FieldMessage } from '@/components/ui/field-message';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import { REPORT_REASONS, type ReportReason } from '../../api/contract';

/** Who a remove, block or report popup is about. */
export type PartnerTarget = { id: string; name: string; firstName: string };

/** The backend keeps up to this many characters of a report's details. */
export const REPORT_DETAILS_MAX = 500;
import { TEXTAREA } from '../partner-bits';

/** Keeps the last partner on screen while a popup plays its closing animation. */
function useShownPartner(partner: PartnerTarget | null): PartnerTarget | null {
  const [shown, setShown] = useState(partner);
  if (partner && partner !== shown) setShown(partner);
  return shown;
}

type ConfirmProps = {
  partner: PartnerTarget | null;
  onCancel: () => void;
  onConfirm: (partner: PartnerTarget) => void;
  /** Where focus goes once the popup has closed (the row may be gone). */
  onClosed?: () => void;
};

type BlockProps = ConfirmProps & {
  /** The red alert badge above the title (Messages' "block (popup)"). */
  hasIcon?: boolean;
};

/**
 * Remove connection (design "remove connection (popup)"): a centred alert popup on tablet
 * and desktop, a centred card on phones. Cancel is focused first, so Enter never removes by accident.
 */
export function RemovePartnerDialog({ partner, onCancel, onConfirm, onClosed }: ConfirmProps) {
  const t = useTranslations('Partners');
  const titleId = useId();
  const bodyId = useId();
  const shown = useShownPartner(partner);

  return (
    <Dialog
      open={partner !== null}
      isAlert
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={onCancel}
      onClosed={onClosed}
    >
      {shown ? (
        <>
          <div className="flex flex-col gap-2">
            <h2 id={titleId} className="text-h3 font-semibold text-fg">
              <span className="md:hidden">{t('remove.titleShort', { name: shown.name })}</span>
              <span className="hidden md:inline">{t('remove.title', { name: shown.name })}</span>
            </h2>
            <p id={bodyId} className="text-body-md text-fg-secondary">
              {t('remove.body', { firstName: shown.firstName })}
            </p>
          </div>
          <DialogActions>
            <Button
              variant="secondary"
              size="md"
              onClick={onCancel}
              data-autofocus
              className="max-md:h-12"
            >
              {t('cancel')}
            </Button>
            <Button
              variant="danger"
              size="md"
              onClick={() => onConfirm(shown)}
              className="max-md:h-12"
            >
              {t('remove.confirm')}
            </Button>
          </DialogActions>
        </>
      ) : null}
    </Dialog>
  );
}

/** Block (design "block (popup)"): what blocking does, that it's silent, and where to undo it. */
export function BlockPartnerDialog({
  partner,
  onCancel,
  onConfirm,
  onClosed,
  hasIcon = false,
}: BlockProps) {
  const t = useTranslations('Partners');
  const titleId = useId();
  const bodyId = useId();
  const shown = useShownPartner(partner);

  return (
    <Dialog
      open={partner !== null}
      isAlert
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={onCancel}
      onClosed={onClosed}
    >
      {shown ? (
        <>
          <div className="flex flex-col gap-2">
            {hasIcon ? (
              <span
                aria-hidden
                className="mb-3 grid size-11 animate-pop place-items-center rounded-full bg-danger-bg text-icon-danger"
              >
                <ShellIcon name="alert" size={22} />
              </span>
            ) : null}
            <h2 id={titleId} className="text-h3 font-semibold text-fg">
              {t('block.title', { name: shown.name })}
            </h2>
            <p id={bodyId} className="text-body-md text-fg-secondary">
              {t('block.body', { firstName: shown.firstName })}
            </p>
            <p className="text-caption text-fg-tertiary">{t('block.note')}</p>
          </div>
          <DialogActions>
            <Button
              variant="secondary"
              size="md"
              onClick={onCancel}
              data-autofocus
              className="max-md:h-12"
            >
              {t('cancel')}
            </Button>
            <Button
              variant="danger"
              size="md"
              onClick={() => onConfirm(shown)}
              className="max-md:h-12"
            >
              {t('block.confirm')}
            </Button>
          </DialogActions>
        </>
      ) : null}
    </Dialog>
  );
}

export { REPORT_REASONS, type ReportReason };

export type PartnerReport = { reason: ReportReason; details: string; alsoBlock: boolean };

type ReportDialogProps = {
  partner: PartnerTarget | null;
  onCancel: () => void;
  onSend: (partner: PartnerTarget, report: PartnerReport) => void;
  onClosed?: () => void;
};

/** Report (design "report (popup)"): a reason, optional details and "Also block". */
export function ReportPartnerDialog({ partner, onCancel, onSend, onClosed }: ReportDialogProps) {
  const titleId = useId();
  const shown = useShownPartner(partner);
  return (
    <Dialog
      open={partner !== null}
      labelledBy={titleId}
      onDismiss={onCancel}
      onClosed={onClosed}
      className="md:max-h-[calc(100dvh-48px)] md:w-[480px] md:overflow-y-auto"
    >
      {shown ? (
        <ReportForm
          key={shown.id}
          partner={shown}
          titleId={titleId}
          onCancel={onCancel}
          onSend={onSend}
        />
      ) : null}
    </Dialog>
  );
}

type ReportFormProps = Omit<ReportDialogProps, 'partner' | 'onClosed'> & {
  partner: PartnerTarget;
  titleId: string;
};

function ReportForm({ partner, titleId, onCancel, onSend }: ReportFormProps) {
  const t = useTranslations('Partners');
  const reasonLabelId = useId();
  const detailsId = useId();
  const errorId = useId();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [hasError, setHasError] = useState(false);

  return (
    <form
      noValidate
      className="flex flex-col gap-4 md:gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!reason) {
          setHasError(true);
          event.currentTarget.querySelector<HTMLInputElement>('input[type="radio"]')?.focus();
          return;
        }
        onSend(partner, { reason, details: details.trim(), alsoBlock });
      }}
    >
      <h2 id={titleId} className="text-h3 font-semibold text-fg">
        {t('report.title', { name: partner.name })}
      </h2>

      <fieldset
        aria-labelledby={reasonLabelId}
        aria-describedby={hasError ? errorId : undefined}
        aria-invalid={hasError || undefined}
        className="flex flex-col gap-2"
      >
        <legend id={reasonLabelId} className="mb-2 text-body-md font-medium text-fg">
          {t('report.reason')}
        </legend>
        {REPORT_REASONS.map((value, index) => {
          const isChecked = reason === value;
          return (
            <label
              key={value}
              className={cn(
                'flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-body-sm text-fg md:min-h-10',
                'transition-[border-color,background-color] duration-150 ease-out has-focus-visible:shadow-focus',
                isChecked ? 'border-focus bg-brand-soft' : 'border-line hover:border-line-strong',
                hasError && !reason && 'border-danger',
              )}
            >
              <input
                type="radio"
                name="report-reason"
                value={value}
                checked={isChecked}
                data-autofocus={index === 0 || undefined}
                onChange={() => {
                  setReason(value);
                  setHasError(false);
                }}
                className="size-4 shrink-0 cursor-pointer accent-action-primary"
              />
              {t(`report.reasons.${value}`)}
            </label>
          );
        })}
        {hasError ? <FieldMessage id={errorId}>{t('report.reasonRequired')}</FieldMessage> : null}
      </fieldset>

      <div className="flex flex-col gap-2">
        <label htmlFor={detailsId} className="text-body-md font-medium text-fg">
          {t('report.details')}
        </label>
        <textarea
          id={detailsId}
          value={details}
          maxLength={REPORT_DETAILS_MAX}
          onChange={(event) => setDetails(event.target.value)}
          placeholder={t('report.detailsPlaceholder')}
          className={`${TEXTAREA} h-[88px]`}
        />
      </div>

      <Checkbox
        label={t('report.alsoBlock', { name: partner.name })}
        checked={alsoBlock}
        onChange={(event) => setAlsoBlock(event.target.checked)}
      />
      <p className="text-caption text-fg-tertiary">
        {t('report.note', { firstName: partner.firstName })}
      </p>

      <DialogActions>
        <Button
          type="button"
          variant="secondary"
          size="md"
          onClick={onCancel}
          className="max-md:h-12"
        >
          {t('cancel')}
        </Button>
        <Button type="submit" variant="danger" size="md" className="max-md:h-12">
          {t('report.send')}
        </Button>
      </DialogActions>
    </form>
  );
}
