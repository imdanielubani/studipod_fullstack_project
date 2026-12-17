'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { TextField } from '@/components/ui/text-field';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';

import {
  cardBrandOf,
  cardDigits,
  formatCardNumber,
  formatExpiry,
  isCardNumberValid,
  isSecurityCodeValid,
  parseExpiry,
} from '../lib/billing';
import type { CheckoutCard } from '../lib/billing-store';

type CardField = 'number' | 'expiry' | 'securityCode' | 'nameOnCard';

/**
 * A card being typed in (checkout, Add a payment method). The number and security code only
 * live here while the form is open: once checked, just the brand, last four digits and
 * expiry are handed on, as a payment provider would return them.
 */
export function useCardForm(startingName: string) {
  const [number, setNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [securityCode, setSecurityCode] = useState('');
  const [nameOnCard, setNameOnCard] = useState(startingName);
  const [errors, setErrors] = useState<Partial<Record<CardField, true>>>({});
  const [isDeclined, setIsDeclined] = useState(false);

  const brand = cardBrandOf(cardDigits(number));
  const clear = (field: CardField) => {
    setErrors((current) => ({ ...current, [field]: undefined }));
    if (field === 'number') setIsDeclined(false);
  };

  /** Checks every field; returns the card to save, or null and marks what's wrong. */
  const check = (): CheckoutCard | null => {
    const parsed = parseExpiry(expiry, new Date());
    const found: Partial<Record<CardField, true>> = {};
    if (!isCardNumberValid(number)) found.number = true;
    if (!parsed) found.expiry = true;
    if (!isSecurityCodeValid(securityCode, brand)) found.securityCode = true;
    if (!nameOnCard.trim()) found.nameOnCard = true;
    setErrors(found);
    if (Object.keys(found).length > 0 || !parsed) return null;
    const digits = cardDigits(number);
    return { brand, last4: digits.slice(-4), expMonth: parsed.month, expYear: parsed.year };
  };

  return {
    values: { number, expiry, securityCode, nameOnCard },
    brand,
    errors,
    isDeclined,
    setIsDeclined,
    digits: cardDigits(number),
    setNumber: (value: string) => {
      setNumber(formatCardNumber(value));
      clear('number');
    },
    setExpiry: (value: string) => {
      setExpiry(formatExpiry(value));
      clear('expiry');
    },
    setSecurityCode: (value: string) => {
      setSecurityCode(value.replace(/\D/g, '').slice(0, 4));
      clear('securityCode');
    },
    setNameOnCard: (value: string) => {
      setNameOnCard(value);
      clear('nameOnCard');
    },
    check,
  };
}

export type CardForm = ReturnType<typeof useCardForm>;

/** Card number, then Expiry beside Security code, then Name on card (design "2. Payment"). */
export function CardFields({ form, disabled = false }: { form: CardForm; disabled?: boolean }) {
  const t = useTranslations('Billing.Checkout');
  const { values, errors } = form;
  return (
    <div className="flex flex-col gap-4">
      <TextField
        appearance="outline"
        label={t('cardNumber')}
        value={values.number}
        onChange={(event) => form.setNumber(event.target.value)}
        inputMode="numeric"
        autoComplete="cc-number"
        placeholder="1234 1234 1234 1234"
        maxLength={23}
        disabled={disabled}
        error={
          form.isDeclined ? t('declinedField') : errors.number ? t('errors.cardNumber') : undefined
        }
        leading={<ShellIcon name="card" size={18} className="shrink-0 text-icon" />}
      />
      <div className="grid grid-cols-2 gap-3">
        <TextField
          appearance="outline"
          label={t('expiry')}
          value={values.expiry}
          onChange={(event) => form.setExpiry(event.target.value)}
          inputMode="numeric"
          autoComplete="cc-exp"
          placeholder={t('expiryPlaceholder')}
          maxLength={7}
          disabled={disabled}
          error={errors.expiry ? t('errors.expiry') : undefined}
        />
        <TextField
          appearance="outline"
          label={t('securityCode')}
          type="password"
          value={values.securityCode}
          onChange={(event) => form.setSecurityCode(event.target.value)}
          inputMode="numeric"
          autoComplete="cc-csc"
          placeholder={form.brand === 'amex' ? '••••' : '•••'}
          maxLength={4}
          disabled={disabled}
          error={
            errors.securityCode
              ? t('errors.securityCode', { count: form.brand === 'amex' ? 4 : 3 })
              : undefined
          }
        />
      </div>
      <TextField
        appearance="outline"
        label={t('nameOnCard')}
        value={values.nameOnCard}
        onChange={(event) => form.setNameOnCard(event.target.value)}
        autoComplete="cc-name"
        disabled={disabled}
        error={errors.nameOnCard ? t('errors.nameOnCard') : undefined}
      />
    </div>
  );
}
