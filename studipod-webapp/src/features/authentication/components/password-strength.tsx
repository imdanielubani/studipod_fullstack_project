'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utilities/cn';

import { assessPassword, type PasswordContext, type PasswordScore } from '../lib/password';

const LEVELS = {
  1: { key: 'tooWeak', bar: 'bg-danger', text: 'text-danger-fg' },
  2: { key: 'fair', bar: 'bg-warning', text: 'text-warning-fg' },
  3: { key: 'good', bar: 'bg-success', text: 'text-success-fg' },
  4: { key: 'strong', bar: 'bg-success', text: 'text-success-fg' },
} as const satisfies Record<PasswordScore, { key: string; bar: string; text: string }>;

const BARS = [1, 2, 3, 4] as const;

type PasswordStrengthProps = {
  password: string;
  /** Name and email already in the form, so a password built from them rates lower. */
  context?: PasswordContext;
};

/**
 * Four 4px bars filling in red → amber → green, the level ("Strength: Good") and one tip on
 * how to make the password harder to guess. Hidden until the candidate starts typing.
 */
export function PasswordStrength({ password, context }: PasswordStrengthProps) {
  const t = useTranslations('Auth.Common.strength');
  if (!password) return null;
  const { score, hint } = assessPassword(password, context);
  const level = LEVELS[score];

  return (
    <div className="flex flex-col gap-1.5">
      <div aria-hidden className="flex gap-1">
        {BARS.map((bar) => (
          <span
            key={bar}
            className={cn(
              'h-1 flex-1 rounded-[2px] motion-safe:transition-colors motion-safe:duration-200',
              bar <= score ? level.bar : 'bg-line',
            )}
          />
        ))}
      </div>
      <p aria-live="polite" aria-atomic className="text-caption">
        <span className="text-fg-tertiary">{t('label')}: </span>
        <span className={cn('font-medium', level.text)}>{t(level.key)}</span>
        {hint ? <span className="text-fg-secondary"> · {t(`hints.${hint}`)}</span> : null}
      </p>
    </div>
  );
}
