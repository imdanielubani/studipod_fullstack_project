'use client';

import type { BillingOverview } from '../../api/contract';
import { formatMonth, formatMonthShort } from '../../lib/format';
import { formatUsd } from '../../lib/money';

type Month = BillingOverview['revenueByMonth'][number];

const GRID_LINES = 4;
const CENTS_PER_DOLLAR = 100;

/** A round top for the axis ($0, $250, $500…) so gridlines land on tidy amounts. */
export function niceMax(cents: number): number {
  if (cents <= 0) return 100 * CENTS_PER_DOLLAR;
  const dollars = cents / CENTS_PER_DOLLAR;
  const magnitude = 10 ** Math.floor(Math.log10(dollars));
  const step = [1, 2, 2.5, 5, 10].find((s) => s * magnitude * GRID_LINES >= dollars) ?? 10;
  return step * magnitude * GRID_LINES * CENTS_PER_DOLLAR;
}

const percent = (value: number, max: number) => `${Math.max(0, (value / max) * 100)}%`;

/**
 * Revenue and refunds by month, last 12 months, as paired bars. The bars are decorative for
 * screen readers: the same figures are in a table they read instead.
 */
export function RevenueChart({ months }: { months: ReadonlyArray<Month> }) {
  const top = niceMax(Math.max(0, ...months.map((m) => Math.max(m.revenueCents, m.refundsCents))));
  const lines = Array.from({ length: GRID_LINES + 1 }, (_, i) => (top / GRID_LINES) * i).reverse();
  const isEmpty = months.every((m) => m.revenueCents === 0 && m.refundsCents === 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-4 text-caption text-fg-secondary">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-sm bg-action" />
          Revenue
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-sm bg-accent-coral" />
          Refunds
        </span>
        {isEmpty ? <span>No payments in the last 12 months yet.</span> : null}
      </div>

      <div aria-hidden className="flex gap-2">
        <div className="relative flex w-12 shrink-0 flex-col justify-between pb-6 text-right text-caption text-fg-tertiary tabular-nums">
          {lines.map((value) => (
            <span
              key={value}
              className="-translate-y-1/2 leading-none first:translate-y-0 last:translate-y-0"
            >
              {formatUsd(Math.round(value))}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between">
            {lines.map((value) => (
              <span key={value} className="block h-px w-full bg-line" />
            ))}
          </div>
          <div className="relative flex h-56 items-stretch gap-1 sm:gap-2">
            {months.map((month, index) => (
              <div key={month.month} className="group relative flex min-w-0 flex-1 flex-col">
                <div className="flex flex-1 items-end justify-center gap-0.5 sm:gap-1">
                  <span
                    className="w-full max-w-4 rounded-t-sm bg-action transition-[height] duration-200 ease-out"
                    style={{ height: percent(month.revenueCents, top) }}
                  />
                  <span
                    className="w-full max-w-4 rounded-t-sm bg-accent-coral transition-[height] duration-200 ease-out"
                    style={{ height: percent(month.refundsCents, top) }}
                  />
                </div>
                <span
                  className={
                    index % 2 === 1
                      ? 'flex h-6 items-end justify-center text-caption text-fg-tertiary max-sm:invisible'
                      : 'flex h-6 items-end justify-center text-caption text-fg-tertiary'
                  }
                >
                  {formatMonthShort(month.month)}
                </span>
                <span className="invisible absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 rounded-md bg-fg px-2 py-1 text-caption whitespace-nowrap text-surface shadow-elevation-sm group-hover:visible">
                  {formatMonth(month.month)}: {formatUsd(month.revenueCents)} revenue,{' '}
                  {formatUsd(month.refundsCents)} refunds
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <table className="sr-only">
        <caption>Revenue and refunds by month, last 12 months</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">Revenue</th>
            <th scope="col">Refunds</th>
          </tr>
        </thead>
        <tbody>
          {months.map((month) => (
            <tr key={month.month}>
              <th scope="row">{formatMonth(month.month)}</th>
              <td>{formatUsd(month.revenueCents)}</td>
              <td>{formatUsd(month.refundsCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
