'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { Alert, AlertAction } from '@/components/ui/alert';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { useSampleRequest } from '@/features/settings/components/settings-ui';
import type { SettingsPreview } from '@/features/settings/lib/sample-settings';
import { cn } from '@/lib/utilities/cn';

import { BILLING_ERROR_REFERENCE, PLUS_PRICE, formatDay, formatMoney } from '../lib/billing';
import {
  defaultCard,
  lastDayOfPlus,
  nextCharge,
  useBillingStore,
  type BillingDetails,
  type CheckoutCard,
  type Invoice,
  type SavedCard,
} from '../lib/billing-store';
import {
  BillingDetailsCard,
  BillingHistoryEmpty,
  InvoicesCard,
  NextPaymentCard,
  NoPaymentMethod,
  PaymentMethodsCard,
} from './billing-cards';
import {
  AddCardPopup,
  CancelConfirmPopup,
  CancelReasonPopup,
  EditDetailsPopup,
  InvoicePopup,
  SwitchAnnualPopup,
  useBillingToast,
} from './billing-dialogs';
import { FOCUS, useBillingAccount, useCardName } from './billing-ui';
import { CurrentPlanCard, PremiumCard, UsageCard } from './plan-cards';

type Popup =
  | { kind: 'invoice'; invoice: Invoice }
  | { kind: 'addCard' | 'updateCard' | 'details' | 'annual' | 'cancelReason' | 'cancelConfirm' };

/**
 * Settings › Plan & billing (design "Plan & billing"): the plan, this month's usage, invoices,
 * the next payment, cards and billing details on Plus; usage, Billing history and Premium on
 * Free. Every action runs on sample data (nothing is charged or sent) until billing exists.
 * `?preview=` shows loading, couldn't load, Plus and a failed renewal.
 */
export function PlanBilling({ preview }: { preview: SettingsPreview }) {
  const t = useTranslations('Billing.Load');
  const [hasFailedToLoad, setHasFailedToLoad] = useState(preview === 'error');
  const { isBusy: isRetrying, run } = useSampleRequest();

  if (hasFailedToLoad) {
    return (
      <div className="animate-enter">
        <Alert
          tone="danger"
          title={t('errorTitle')}
          actions={
            <AlertAction
              icon="refresh"
              disabled={isRetrying}
              onClick={() => run(() => setHasFailedToLoad(false))}
            >
              {t('retry')}
            </AlertAction>
          }
          footnote={t('reference', { reference: BILLING_ERROR_REFERENCE })}
        >
          {t('errorBody')}
        </Alert>
      </div>
    );
  }
  return <PlanBillingView preview={preview} />;
}

function PlanBillingView({ preview }: { preview: SettingsPreview }) {
  const t = useTranslations('Billing');
  const toast = useBillingToast();
  const cardName = useCardName();
  const { owner, startingDetails } = useBillingAccount();
  const state = useBillingStore();
  const [popup, setPopup] = useState<Popup | null>(null);
  const [isBannerHidden, setIsBannerHidden] = useState(false);
  const resume = useSampleRequest();
  const waitlist = useSampleRequest();
  const payment = useSampleRequest();

  // Design states: Plus paid by card, or a renewal that failed today.
  const showSample = useBillingStore((store) => store.showSample);
  const sample =
    preview === 'plus' ? 'plus' : preview === 'payment-failed' ? 'paymentFailed' : null;
  useEffect(() => {
    if (sample) showSample(owner, sample, { ...startingDetails, postcode: 'SE1 7EH' });
    // Only when the preview or the account changes, not on every edit of the details.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sample, owner, showSample]);

  const { subscription, cards, invoices, details } = state;
  const card = defaultCard(state);
  const close = () => setPopup(null);
  const isPaid = subscription?.source === 'paid';
  const isPastDue = subscription?.status === 'pastDue';
  const failedInvoice = invoices.find((invoice) => invoice.status === 'failed');
  const renewsShort = subscription?.renewsOn ? formatDay(subscription.renewsOn, 'short') : '';

  const paidToast = () => {
    const paid = useBillingStore.getState();
    const paidCard = defaultCard(paid);
    toast(
      'billing-paid',
      t('AddCard.paidTitle'),
      t('AddCard.paidBody', {
        amount: formatMoney(failedInvoice?.amount ?? PLUS_PRICE.monthly),
        card: paidCard ? cardName(paidCard) : '',
        date: paid.subscription ? formatDay(paid.subscription.renewsOn, 'short') : '',
      }),
    );
  };

  const onCardAdded = (added: CheckoutCard, makeDefault: boolean) => {
    const wasUpdate = popup?.kind === 'updateCard';
    const saved = state.addCard(added, makeDefault);
    close();
    if (wasUpdate) {
      state.payFailedInvoice();
      paidToast();
      return;
    }
    const name = cardName(saved);
    const hasRenewal = subscription?.status === 'active' && subscription.renewsOn;
    toast(
      'billing-card-added',
      t('AddCard.addedTitle'),
      makeDefault
        ? hasRenewal
          ? t('AddCard.addedDefault', { card: name, date: renewsShort })
          : t('AddCard.addedDefaultNoRenewal', { card: name })
        : t('AddCard.addedSaved', { card: name }),
    );
  };

  const onMakeDefault = (chosen: SavedCard) => {
    state.makeDefault(chosen.id);
    const name = cardName(chosen);
    toast(
      'billing-default-card',
      t('AddCard.defaultTitle'),
      subscription?.status === 'active' && subscription.renewsOn
        ? t('AddCard.addedDefault', { card: name, date: renewsShort })
        : t('AddCard.addedDefaultNoRenewal', { card: name }),
    );
  };

  const onDetailsSaved = (saved: BillingDetails) => {
    state.saveDetails(saved);
    close();
    toast('billing-details-saved', t('EditDetails.savedTitle'), t('EditDetails.savedBody'));
  };

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      {isPastDue && !isBannerHidden ? (
        <div
          role="alert"
          className="flex animate-enter items-center gap-3 rounded-xl border border-danger-subtle bg-danger-bg px-4 py-3"
        >
          <ShellIcon name="alert" size={18} className="shrink-0 text-icon-danger" />
          <p className="min-w-0 flex-1 text-body-sm text-fg">{t('Failed.banner')}</p>
          <button
            type="button"
            onClick={() => setPopup({ kind: 'updateCard' })}
            className={cn(
              'shrink-0 cursor-pointer rounded-sm text-body-sm font-medium text-link hover:underline',
              FOCUS,
            )}
          >
            {t('Failed.updateCard')}
          </button>
          <button
            type="button"
            onClick={() => setIsBannerHidden(true)}
            aria-label={t('Failed.dismiss')}
            className={cn(
              'grid size-7 shrink-0 cursor-pointer place-items-center rounded-full text-icon transition-colors duration-150 ease-out hover:bg-white/60 max-md:hidden',
              FOCUS,
            )}
          >
            <ShellIcon name="x" size={16} />
          </button>
        </div>
      ) : null}

      <CurrentPlanCard
        subscription={subscription}
        isBusy={resume.isBusy}
        onSwitchToAnnual={() => setPopup({ kind: 'annual' })}
        onKeepMonthly={() => {
          state.keepMonthly();
          toast(
            'billing-kept-monthly',
            t('Plus.keptMonthlyTitle'),
            t('Plus.keptMonthlyBody', {
              date: renewsShort,
              price: formatMoney(PLUS_PRICE.monthly),
            }),
          );
        }}
        onCancel={() => setPopup({ kind: 'cancelReason' })}
        onResume={() =>
          resume.run(() => {
            state.resume();
            const resumed = useBillingStore.getState().subscription;
            toast(
              'billing-resumed',
              t('Cancel.resumedTitle'),
              t('Cancel.resumedBody', {
                date: renewsShort,
                price: formatMoney(resumed ? nextCharge(resumed) : PLUS_PRICE.monthly),
              }),
            );
          })
        }
        onUpdateCard={() => setPopup({ kind: 'updateCard' })}
      />

      <UsageCard subscription={subscription} />

      {isPaid && subscription ? (
        <>
          <InvoicesCard
            invoices={invoices}
            onView={(invoice) => setPopup({ kind: 'invoice', invoice })}
            onPayNow={() =>
              payment.run(() => {
                state.payFailedInvoice();
                paidToast();
              })
            }
          />
          <NextPaymentCard subscription={subscription} card={card} />
          <PaymentMethodsCard
            cards={cards}
            defaultCardId={state.defaultCardId}
            onAdd={() => setPopup({ kind: 'addCard' })}
            onMakeDefault={onMakeDefault}
          />
          {details ? (
            <BillingDetailsCard details={details} onEdit={() => setPopup({ kind: 'details' })} />
          ) : null}
        </>
      ) : null}

      {subscription ? null : (
        <>
          <BillingHistoryEmpty />
          <NoPaymentMethod />
        </>
      )}

      {isPaid ? null : (
        <PremiumCard
          isWaitlisted={state.isWaitlisted}
          isJoining={waitlist.isBusy}
          onJoin={() =>
            waitlist.run(() => {
              state.joinWaitlist();
              toast(
                'billing-waitlist',
                t('Premium.joinedTitle'),
                t('Premium.joinedBody', { email: startingDetails.email }),
              );
            })
          }
        />
      )}

      <InvoicePopup
        invoice={popup?.kind === 'invoice' ? popup.invoice : null}
        card={
          popup?.kind === 'invoice'
            ? (cards.find((saved) => saved.id === popup.invoice.cardId) ?? card)
            : card
        }
        details={details}
        onClose={close}
      />
      <AddCardPopup
        mode={popup?.kind === 'addCard' ? 'add' : popup?.kind === 'updateCard' ? 'update' : null}
        startingName={details?.name ?? startingDetails.name}
        hasCards={cards.length > 0}
        owed={failedInvoice?.amount ?? PLUS_PRICE.monthly}
        onClose={close}
        onAdded={onCardAdded}
      />
      <EditDetailsPopup
        details={popup?.kind === 'details' ? (details ?? startingDetails) : null}
        onClose={close}
        onSaved={onDetailsSaved}
      />
      <SwitchAnnualPopup
        open={popup?.kind === 'annual'}
        subscription={subscription}
        card={card}
        onClose={close}
        onConfirm={() => {
          state.switchToAnnual();
          close();
          toast(
            'billing-annual',
            t('Annual.doneTitle', { date: renewsShort }),
            t('Annual.doneBody', { annual: formatMoney(PLUS_PRICE.annual) }),
          );
        }}
      />
      <CancelReasonPopup
        open={popup?.kind === 'cancelReason'}
        onKeep={close}
        onContinue={() => setPopup({ kind: 'cancelConfirm' })}
      />
      <CancelConfirmPopup
        open={popup?.kind === 'cancelConfirm'}
        subscription={subscription}
        onKeep={close}
        onConfirm={() => {
          state.cancel();
          close();
          if (!subscription) return;
          toast(
            'billing-cancelled',
            t('Cancel.doneTitle'),
            t('Cancel.doneBody', { date: formatDay(lastDayOfPlus(subscription), 'short') }),
          );
        }}
      />
    </div>
  );
}
