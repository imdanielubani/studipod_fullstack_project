'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DialogActions } from '@/components/ui/dialog';
import { notify } from '@/components/ui/toast';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { Popup, PopupForm, useLastValue } from '@/features/settings/components/dialogs/popup';
import { useSampleRequest } from '@/features/settings/components/settings-ui';
import { cn } from '@/lib/utilities/cn';

import {
  ANNUAL_PER_MONTH,
  ANNUAL_SAVING,
  DECLINED_TEST_CARD,
  FREE_LIMITS,
  PLUS_PRICE,
  formatDay,
  formatMoney,
  type BillingPeriod,
} from '../lib/billing';
import {
  lastDayOfPlus,
  type BillingDetails,
  type CheckoutCard,
  type Invoice,
  type SavedCard,
  type Subscription,
} from '../lib/billing-store';
import { useCardName } from './billing-ui';
import { CardFields, useCardForm } from './card-fields';
import { DetailsFields, useDetailsForm } from './details-fields';
import { InvoiceSummary, useInvoiceActions } from './invoice-summary';

/** Counts each opening of a popup, so its form starts empty every time (nothing typed is kept). */
function useOpenCount(isOpen: boolean): number {
  const [count, setCount] = useState(0);
  const [wasOpen, setWasOpen] = useState(false);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) setCount((current) => current + 1);
  }
  return count;
}

/** A Plan & billing toast with the shared close label. */
export function useBillingToast() {
  const t = useTranslations('Billing');
  return (id: string, title: string, description?: string) =>
    notify.success({ id, title, description, dismissLabel: t('dismiss') });
}

/** One invoice: who it's from and to, the amounts, Email me a copy and Download PDF. */
export function InvoicePopup({
  invoice,
  card,
  details,
  onClose,
}: {
  invoice: Invoice | null;
  card: SavedCard | null;
  details: BillingDetails | null;
  onClose: () => void;
}) {
  const t = useTranslations('Billing.Invoice');
  const cardName = useCardName();
  const shown = useLastValue(invoice);
  const actions = useInvoiceActions(shown, card, details);
  if (!shown) return null;
  const when = formatDay(shown.issuedOn, 'long');
  return (
    <Popup
      open={invoice !== null}
      onDismiss={onClose}
      width="lg"
      title={t('title', { number: shown.number })}
      eyebrow={
        card
          ? t(shown.status === 'paid' ? 'paidOn' : 'failedOn', { date: when, card: cardName(card) })
          : null
      }
    >
      <InvoiceSummary invoice={shown} card={card} details={details} />
      <DialogActions>
        <Button
          variant="secondary"
          size="md"
          onClick={actions.email}
          isLoading={actions.isEmailing}
          className="gap-2 max-md:h-11"
        >
          {actions.isEmailing ? null : <ShellIcon name="mail" size={16} />}
          {t('email')}
        </Button>
        <Button size="md" onClick={actions.download} className="gap-2 max-md:h-11">
          <ShellIcon name="folder" size={16} />
          {t('download')}
        </Button>
      </DialogActions>
    </Popup>
  );
}

type AddCardMode = 'add' | 'update';

/**
 * Add a payment method (or Update your card after a failed payment, which also pays what's
 * owed). The sample declines the payment providers' "declined" test card.
 */
export function AddCardPopup({
  mode,
  startingName,
  hasCards,
  owed,
  onClose,
  onAdded,
}: {
  mode: AddCardMode | null;
  startingName: string;
  hasCards: boolean;
  owed: number;
  onClose: () => void;
  onAdded: (card: CheckoutCard, makeDefault: boolean) => void;
}) {
  const shown = useLastValue(mode);
  const openCount = useOpenCount(mode !== null);
  return (
    <Popup open={mode !== null} onDismiss={onClose} title={<AddCardTitle mode={shown ?? 'add'} />}>
      {shown ? (
        <AddCardForm
          key={openCount}
          mode={shown}
          startingName={startingName}
          hasCards={hasCards}
          owed={owed}
          onCancel={onClose}
          onAdded={onAdded}
        />
      ) : null}
    </Popup>
  );
}

function AddCardTitle({ mode }: { mode: AddCardMode }) {
  const t = useTranslations('Billing.AddCard');
  return <>{mode === 'update' ? t('updateTitle') : t('title')}</>;
}

function AddCardForm({
  mode,
  startingName,
  hasCards,
  owed,
  onCancel,
  onAdded,
}: {
  mode: AddCardMode;
  startingName: string;
  hasCards: boolean;
  owed: number;
  onCancel: () => void;
  onAdded: (card: CheckoutCard, makeDefault: boolean) => void;
}) {
  const t = useTranslations('Billing.AddCard');
  const form = useCardForm(startingName);
  const [makeDefault, setMakeDefault] = useState(true);
  const { isBusy, run } = useSampleRequest();
  const isAlwaysDefault = mode === 'update' || !hasCards;
  return (
    <PopupForm
      onSubmit={() => {
        const card = form.check();
        if (!card) return;
        run(() => {
          if (form.digits === DECLINED_TEST_CARD) {
            form.setIsDeclined(true);
            return;
          }
          onAdded(card, isAlwaysDefault || makeDefault);
        });
      }}
      onCancel={onCancel}
      cancelLabel={t('cancel')}
      submitLabel={
        mode === 'update' ? t('submitUpdate', { price: formatMoney(owed) }) : t('submit')
      }
      submittingLabel={t('adding')}
      isSubmitting={isBusy}
    >
      <CardFields form={form} disabled={isBusy} />
      {isAlwaysDefault ? null : (
        <Checkbox
          label={t('useForFuture')}
          checked={makeDefault}
          onChange={(event) => setMakeDefault(event.target.checked)}
          disabled={isBusy}
        />
      )}
    </PopupForm>
  );
}

/** Billing details: who invoices are made out to. */
export function EditDetailsPopup({
  details,
  onClose,
  onSaved,
}: {
  details: BillingDetails | null;
  onClose: () => void;
  onSaved: (details: BillingDetails) => void;
}) {
  const t = useTranslations('Billing.EditDetails');
  const shown = useLastValue(details);
  const openCount = useOpenCount(details !== null);
  return (
    <Popup
      open={details !== null}
      onDismiss={onClose}
      title={t('title')}
      description={t('subtitle')}
      width="lg"
    >
      {shown ? (
        <EditDetailsForm key={openCount} details={shown} onCancel={onClose} onSaved={onSaved} />
      ) : null}
    </Popup>
  );
}

function EditDetailsForm({
  details,
  onCancel,
  onSaved,
}: {
  details: BillingDetails;
  onCancel: () => void;
  onSaved: (details: BillingDetails) => void;
}) {
  const t = useTranslations('Billing.EditDetails');
  const form = useDetailsForm(details);
  const { isBusy, run } = useSampleRequest();
  return (
    <PopupForm
      onSubmit={() => {
        const checked = form.check();
        if (checked) run(() => onSaved(checked));
      }}
      onCancel={onCancel}
      cancelLabel={t('cancel')}
      submitLabel={t('save')}
      submittingLabel={t('saving')}
      isSubmitting={isBusy}
    >
      <DetailsFields form={form} variant="full" disabled={isBusy} />
    </PopupForm>
  );
}

/** Switch to annual billing? Nothing changes until the current month ends. */
export function SwitchAnnualPopup({
  subscription,
  card,
  open,
  onClose,
  onConfirm,
}: {
  subscription: Subscription | null;
  card: SavedCard | null;
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const t = useTranslations('Billing.Annual');
  const cardName = useCardName();
  const { isBusy, run } = useSampleRequest();
  // Plus given by the team has nothing to renew, switch or cancel.
  if (!subscription?.renewsOn) return null;
  const annual = formatMoney(PLUS_PRICE.annual);
  return (
    <Popup
      open={open}
      onDismiss={isBusy ? undefined : onClose}
      title={t('title')}
      description={t('body', {
        annual,
        monthly: formatMoney(PLUS_PRICE.monthly),
        perMonth: formatMoney(ANNUAL_PER_MONTH),
        saving: formatMoney(ANNUAL_SAVING),
      })}
    >
      <PopupForm
        onSubmit={() => run(onConfirm)}
        onCancel={onClose}
        cancelLabel={t('keep')}
        submitLabel={t('confirm')}
        submittingLabel={t('switching')}
        isSubmitting={isBusy}
      >
        <div className="flex flex-col gap-0.5 rounded-lg bg-subtle px-3 py-2.5 text-body-sm">
          <p className="text-body-md font-medium text-fg">{t('noteTitle')}</p>
          <p className="text-fg-secondary">
            {t('noteBody', {
              lastDay: formatDay(lastDayOfPlus(subscription), 'short'),
              annual,
              card: card ? cardName(card) : '',
              date: formatDay(subscription.renewsOn, 'long'),
            })}
          </p>
        </div>
      </PopupForm>
    </Popup>
  );
}

const CANCEL_REASONS = ['price', 'examOver', 'video', 'feature', 'other'] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number];

/** Cancel Plus, step 1: why (optional), then Continue. */
export function CancelReasonPopup({
  open,
  onKeep,
  onContinue,
}: {
  open: boolean;
  onKeep: () => void;
  onContinue: (reason: CancelReason | null) => void;
}) {
  const t = useTranslations('Billing.Cancel');
  const [reason, setReason] = useState<CancelReason | null>(null);
  const legendId = useId();
  return (
    <Popup
      open={open}
      onDismiss={onKeep}
      onClosed={() => setReason(null)}
      title={t('reasonTitle')}
      eyebrow={t('reasonSubtitle')}
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          onContinue(reason);
        }}
        className="flex flex-col gap-4 md:gap-5"
      >
        <fieldset aria-labelledby={legendId} className="flex flex-col gap-1">
          <legend id={legendId} className="sr-only">
            {t('reasonTitle')}
          </legend>
          {CANCEL_REASONS.map((value) => (
            <label
              key={value}
              className={cn(
                'flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-1 text-body-md text-fg',
                'transition-colors duration-150 ease-out hover:bg-canvas',
              )}
            >
              <input
                type="radio"
                name="cancel-plus-reason"
                value={value}
                checked={reason === value}
                onChange={() => setReason(value)}
                className="size-4 shrink-0 cursor-pointer accent-action-primary"
              />
              {t(`reasons.${value}`)}
            </label>
          ))}
        </fieldset>
        <DialogActions>
          <Button
            variant="secondary"
            size="md"
            onClick={onKeep}
            data-autofocus
            className="max-md:h-11"
          >
            {t('keep')}
          </Button>
          <Button type="submit" size="md" className="max-md:h-11">
            {t('continue')}
          </Button>
        </DialogActions>
      </form>
    </Popup>
  );
}

/** Cancel Plus, step 2: what happens, then Keep Plus (focused first) or Cancel Plus. */
export function CancelConfirmPopup({
  subscription,
  open,
  onKeep,
  onConfirm,
}: {
  subscription: Subscription | null;
  open: boolean;
  onKeep: () => void;
  onConfirm: () => void;
}) {
  const t = useTranslations('Billing.Cancel');
  const { isBusy, run } = useSampleRequest();
  // Plus given by the team has nothing to renew, switch or cancel.
  if (!subscription?.renewsOn) return null;
  const period: BillingPeriod = subscription.period;
  const points = [
    t('keepUntil', { date: formatDay(lastDayOfPlus(subscription), 'long') }),
    t('backToFree', {
      date: formatDay(subscription.renewsOn, 'short'),
      minutes: FREE_LIMITS.videoMinutes,
      requests: FREE_LIMITS.partnerRequests,
    }),
    t('stays'),
    t('noRefund', { period }),
  ];
  return (
    <Popup open={open} onDismiss={isBusy ? undefined : onKeep} title={t('title')} isAlert>
      <PopupForm
        onSubmit={() => run(onConfirm)}
        onCancel={onKeep}
        cancelLabel={t('keep')}
        submitLabel={t('confirm')}
        submittingLabel={t('cancelling')}
        isSubmitting={isBusy}
        tone="danger"
        isCancelFirst
      >
        <ul className="flex list-disc flex-col gap-2 pl-5 text-body-md text-fg-secondary marker:text-fg-tertiary">
          {points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      </PopupForm>
    </Popup>
  );
}
