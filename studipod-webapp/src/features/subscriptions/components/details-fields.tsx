'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { COUNTRIES } from '@/features/settings/lib/sample-settings';
import { cn } from '@/lib/utilities/cn';

import { EMAIL_PATTERN } from '../lib/billing';
import type { BillingDetails } from '../lib/billing-store';

type DetailsField = 'name' | 'postcode' | 'email';

const COUNTRY_OPTIONS = COUNTRIES.map((country) => ({
  value: country.code,
  label: country.name,
}));

/** Billing details being edited (checkout, the Billing details popup). */
export function useDetailsForm(starting: BillingDetails) {
  const [draft, setDraft] = useState(starting);
  const [errors, setErrors] = useState<Partial<Record<DetailsField, true>>>({});
  const update = (changes: Partial<BillingDetails>) => {
    setDraft((current) => ({ ...current, ...changes }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(changes)) delete next[key as DetailsField];
      return next;
    });
  };
  /** Checks the required fields; returns the tidied details, or null and marks what's wrong. */
  const check = (): BillingDetails | null => {
    const tidy: BillingDetails = {
      name: draft.name.trim(),
      countryCode: draft.countryCode,
      postcode: draft.postcode.trim().toUpperCase(),
      address: draft.address.trim(),
      vatNumber: draft.vatNumber.trim().toUpperCase(),
      email: draft.email.trim(),
    };
    const found: Partial<Record<DetailsField, true>> = {};
    if (!tidy.name) found.name = true;
    if (!tidy.postcode) found.postcode = true;
    if (!EMAIL_PATTERN.test(tidy.email)) found.email = true;
    setErrors(found);
    return Object.keys(found).length > 0 ? null : tidy;
  };
  return { draft, errors, update, check };
}

export type DetailsForm = ReturnType<typeof useDetailsForm>;

/**
 * The fields: `full` (the popup) adds Address and VAT number; `checkout` has Full name,
 * Country and Postcode, and Email for receipts. Phones show checkout's name and email only
 * when one needs fixing (they come from the account).
 */
export function DetailsFields({
  form,
  variant,
  disabled = false,
}: {
  form: DetailsForm;
  variant: 'full' | 'checkout';
  disabled?: boolean;
}) {
  const t = useTranslations('Billing.Checkout');
  const te = useTranslations('Billing.EditDetails');
  const tc = useTranslations('Settings.Common');
  const { draft, errors, update } = form;
  const isCheckout = variant === 'checkout';
  return (
    <div className="flex flex-col gap-4">
      <TextField
        appearance="outline"
        label={isCheckout ? t('fullName') : te('name')}
        value={draft.name}
        onChange={(event) => update({ name: event.target.value })}
        autoComplete="name"
        disabled={disabled}
        error={errors.name ? t('errors.fullName') : undefined}
        className={cn(isCheckout && !errors.name && 'max-md:hidden')}
      />
      <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
        <SelectField
          appearance="outline"
          label={t('country')}
          placeholder={t('country')}
          sheetTitle={t('country')}
          closeLabel={tc('close')}
          search="panel"
          searchPlaceholder={t('countrySearch')}
          renderNoResults={(query) => (
            <p className="px-3 py-2 text-body-sm text-fg-secondary">
              {t('noCountries', { query })}
            </p>
          )}
          options={COUNTRY_OPTIONS}
          value={draft.countryCode}
          onChange={(countryCode) => update({ countryCode })}
          disabled={disabled}
        />
        <TextField
          appearance="outline"
          label={t('postcode')}
          value={draft.postcode}
          onChange={(event) => update({ postcode: event.target.value })}
          autoComplete="postal-code"
          disabled={disabled}
          error={errors.postcode ? t('errors.postcode') : undefined}
        />
      </div>
      {isCheckout ? null : (
        <>
          <TextField
            appearance="outline"
            label={te('address')}
            placeholder={te('addressPlaceholder')}
            value={draft.address}
            onChange={(event) => update({ address: event.target.value })}
            autoComplete="street-address"
            disabled={disabled}
          />
          <TextField
            appearance="outline"
            label={te('vatNumber')}
            placeholder={te('vatPlaceholder')}
            value={draft.vatNumber}
            onChange={(event) => update({ vatNumber: event.target.value })}
            disabled={disabled}
          />
        </>
      )}
      <TextField
        appearance="outline"
        label={t('email')}
        type="email"
        inputMode="email"
        autoComplete="email"
        value={draft.email}
        onChange={(event) => update({ email: event.target.value })}
        disabled={disabled}
        error={errors.email ? t('errors.email') : undefined}
        className={cn(isCheckout && !errors.email && 'max-md:hidden')}
      />
    </div>
  );
}
