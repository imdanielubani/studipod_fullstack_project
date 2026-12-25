'use client';

import { Check } from 'lucide-react';
import { useState } from 'react';

import { SegmentedTabs } from '@/features/examination-management/components/shared/controls';

import type { Interval } from '../../api/contract';
import { LIMIT_ROWS } from '../../lib/format';
import { dollarsToCents, formatUsd } from '../../lib/money';
import { formToLimits, yearlySaving, type PlanForm } from '../../lib/plan-form';

const priceOf = (text: string) => (text.trim() ? dollarsToCents(text) : null);

/** The candidate-facing price block: the price, coming soon, or Free. */
function PriceBlock({
  form,
  isDefault,
  interval,
}: {
  form: PlanForm;
  isDefault: boolean;
  interval: Interval;
}) {
  if (isDefault) {
    return (
      <p className="flex items-baseline gap-1">
        <span className="text-h2 font-bold text-fg">$0</span>
        <span className="text-body-sm text-fg-secondary">forever</span>
      </p>
    );
  }
  if (form.comingSoonLabel.trim()) {
    return <p className="text-h3 font-semibold text-fg">{form.comingSoonLabel.trim()}</p>;
  }
  const monthly = priceOf(form.monthlyPrice);
  const yearly = priceOf(form.yearlyPrice);
  const cents = interval === 'month' ? monthly : yearly;
  const saving = interval === 'year' ? yearlySaving(monthly, yearly) : null;
  if (cents === null) {
    return <p className="text-body-md text-fg-secondary">No {interval}ly price yet</p>;
  }
  return (
    <div className="flex flex-col gap-1">
      <p className="flex items-baseline gap-1">
        <span className="text-h2 font-bold text-fg tabular-nums">{formatUsd(cents)}</span>
        <span className="text-body-sm text-fg-secondary">/ {interval}</span>
      </p>
      {saving ? (
        <p className="text-caption font-medium text-success-fg">
          Save {formatUsd(saving.cents)} a year ({saving.percent}%)
        </p>
      ) : null}
    </div>
  );
}

function ctaLabel(form: PlanForm, isDefault: boolean): string {
  if (isDefault) return 'Current plan';
  if (form.comingSoonLabel.trim()) return 'Join the waitlist';
  return `Choose ${form.name.trim() || 'this plan'}`;
}

/**
 * Live preview of the plan card on Compare plans, as candidates see it. It follows the form as
 * it's typed; nothing is saved until Save.
 */
export function PlanCardPreview({ form, isDefault }: { form: PlanForm; isDefault: boolean }) {
  const [interval, setPreviewInterval] = useState<Interval>('month');
  const limits = formToLimits(form);
  const features = form.features.map((feature) => feature.text.trim()).filter(Boolean);
  const name = form.name.trim() || 'Plan name';
  const showToggle = !isDefault && !form.comingSoonLabel.trim();

  return (
    <div className="flex flex-col gap-3">
      {showToggle ? (
        <SegmentedTabs
          label="Preview price"
          value={interval}
          onChange={setPreviewInterval}
          tabs={[
            { key: 'month', label: 'Monthly' },
            { key: 'year', label: 'Yearly' },
          ]}
        />
      ) : null}
      <article
        aria-label={`Preview of ${name}`}
        className="relative flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 shadow-elevation-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-h4 font-semibold text-fg">{name}</h3>
          {form.badge.trim() ? (
            <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-caption font-semibold text-link">
              {form.badge.trim()}
            </span>
          ) : null}
        </div>
        {form.description.trim() ? (
          <p className="text-body-sm text-fg-secondary">{form.description.trim()}</p>
        ) : null}
        <PriceBlock form={form} isDefault={isDefault} interval={interval} />
        <span
          aria-hidden
          className="flex h-10 items-center justify-center rounded-md bg-action px-4 text-body-md font-medium text-on-brand"
        >
          {ctaLabel(form, isDefault)}
        </span>
        {features.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {features.map((feature, index) => (
              <li
                key={`${feature}-${index}`}
                className="flex items-start gap-2 text-body-sm text-fg"
              >
                <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-icon-success" />
                {feature}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-caption text-fg-tertiary">Features you add show here.</p>
        )}
        <dl className="flex flex-col gap-1.5 border-t border-line pt-3">
          {LIMIT_ROWS.map((row) => (
            <div key={row.key} className="flex justify-between gap-3 text-caption">
              <dt className="text-fg-secondary">{row.label}</dt>
              <dd className="text-right font-medium text-fg">{row.value(limits)}</dd>
            </div>
          ))}
        </dl>
      </article>
    </div>
  );
}
