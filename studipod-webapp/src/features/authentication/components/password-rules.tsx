'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utilities/cn';

import { checkPasswordRules, PASSWORD_RULES } from '../lib/password';

type PasswordRulesProps = {
  password: string;
  /**
   * After a submit attempt, unmet rules turn red (design "Validation errors"). Only once
   * something is typed: an empty field gets its own "Create a password" message instead.
   */
  showErrors: boolean;
  id?: string;
};

const ICONS = {
  met: '/icons/ui/check-14-success.svg',
  unmet: '/icons/ui/x-14-danger.svg',
  pending: '/icons/ui/check-14-disabled.svg',
} as const;

/** "8+ characters · A letter · A number · A special character", ticking off as the candidate types. */
export function PasswordRules({ password, showErrors, id }: PasswordRulesProps) {
  const t = useTranslations('Auth.Common.rules');
  const results = checkPasswordRules(password);

  return (
    <ul id={id} aria-label={t('label')} className="grid grid-cols-2 gap-x-4 gap-y-1">
      {PASSWORD_RULES.map((rule) => {
        const state = results[rule] ? 'met' : showErrors ? 'unmet' : 'pending';
        return (
          <li
            key={rule}
            className={cn(
              'flex items-center gap-1 text-caption',
              state === 'met' && 'text-success-fg',
              state === 'unmet' && 'text-danger-fg',
              state === 'pending' && 'text-fg-tertiary',
            )}
          >
            <Image
              src={ICONS[state]}
              alt=""
              width={14}
              height={14}
              unoptimized
              className="size-3.5"
            />
            <span>{t(rule)}</span>
          </li>
        );
      })}
    </ul>
  );
}
