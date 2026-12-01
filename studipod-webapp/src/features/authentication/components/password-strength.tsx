'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utilities/cn';

import { passwordStrength } from '../lib/password';

const LEVELS = {
  1: { key: 'tooWeak', bar: 'bg-danger', text: 'text-danger-fg' },
  2: { key: 'fair', bar: 'bg-warning', text: 'text-warning-fg' },
  3: { key: 'good', bar: 'bg-success', text: 'text-success-fg' },
  4: { key: 'strong', bar: 'bg-success', text: 'text-success-fg' },
} as const;

/** Four 4px bars and a label (design: "Too weak" in red, "Strong" in green). */
export function PasswordStrength({ password }: { password: string }) {
  const t = useTranslations('Auth.Reset.strength');
  if (!password) return null;
  const score = passwordStrength(password);
  const level = LEVELS[score];

  return (
    <div className="flex items-center gap-3">
      <div aria-hidden className="flex flex-1 gap-1">
        {[1, 2, 3, 4].map((bar) => (
          <span
            key={bar}
            className={cn('h-1 flex-1 rounded-[2px]', bar <= score ? level.bar : 'bg-line')}
          />
        ))}
      </div>
      <p className={cn('text-caption font-medium', level.text)}>
        <span className="sr-only">{t('label')}: </span>
        {t(level.key)}
      </p>
    </div>
  );
}
