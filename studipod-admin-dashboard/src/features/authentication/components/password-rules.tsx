import { Circle, CircleAlert, CircleCheck, CircleX } from 'lucide-react';

import { cn } from '@/lib/utils';

import type { PasswordPolicyRule } from '../api/contract';
import { passwordRuleChecks } from '../schemas/auth-schemas';

/** Messages for a password the backend rejected (PASSWORD_POLICY_VIOLATION). */
export const POLICY_MESSAGES: Record<PasswordPolicyRule, string> = {
  TOO_SHORT: 'Use at least 12 characters.',
  TOO_LONG: 'Use at most 128 characters.',
  NO_UPPERCASE: 'Include at least one uppercase letter.',
  NO_SPECIAL_CHARACTER: 'Include at least one special character, such as ! @ # or -.',
  CONTAINS_PERSONAL_INFO: 'Don’t include your name or email.',
  BREACHED: 'This password has appeared in a data breach. Choose a different one.',
};

export type RuleState = 'met' | 'pending' | 'failed';
export type PasswordRule = { label: string; state: RuleState };

/**
 * The password rules shown while typing. They mirror the backend policy; a rule
 * the backend rejected (`rejectedRule`) is shown as failed.
 */
export function buildPasswordRules(
  password: string,
  email: string,
  rejectedRule: PasswordPolicyRule | null = null,
): { rules: ReadonlyArray<PasswordRule>; meetsClientRules: boolean } {
  const checks = passwordRuleChecks(password, email);
  const stateFor = (isMet: boolean, rule: PasswordPolicyRule): RuleState =>
    rejectedRule === rule ? 'failed' : isMet ? 'met' : 'pending';

  return {
    rules: [
      { label: 'At least 12 characters', state: stateFor(checks.minLength, 'TOO_SHORT') },
      {
        label: 'At least 1 uppercase letter (A–Z)',
        state: stateFor(checks.hasUppercase, 'NO_UPPERCASE'),
      },
      {
        label: 'At least 1 special character (such as ! @ # -)',
        state: stateFor(checks.hasSpecialCharacter, 'NO_SPECIAL_CHARACTER'),
      },
      {
        label: 'Doesn’t include your name or email',
        state:
          password.length > 0 && !checks.noPersonalInfo
            ? 'failed'
            : stateFor(checks.noPersonalInfo, 'CONTAINS_PERSONAL_INFO'),
      },
    ],
    meetsClientRules:
      checks.minLength &&
      checks.maxLength &&
      checks.hasUppercase &&
      checks.hasSpecialCharacter &&
      checks.noPersonalInfo,
  };
}

type FailedTone = 'danger' | 'warning';

const ruleStyles = {
  met: { Icon: CircleCheck, icon: 'text-icon-success', text: 'text-success-fg', sr: 'Met' },
  pending: { Icon: Circle, icon: 'text-fg-disabled', text: 'text-fg-secondary', sr: 'Required' },
} as const;

const failedStyles: Record<FailedTone, { Icon: typeof Circle; icon: string; text: string }> = {
  danger: { Icon: CircleX, icon: 'text-icon-danger', text: 'text-danger-fg' },
  warning: { Icon: CircleAlert, icon: 'text-icon-warning', text: 'text-warning-fg' },
};

type PasswordRulesProps = {
  id: string;
  rules: ReadonlyArray<PasswordRule>;
  /** Plain list (password reset) or a tinted box (change password dialog). */
  variant?: 'plain' | 'boxed';
  failedTone?: FailedTone;
};

/** Checklist of password rules; each item announces its state to screen readers. */
export function PasswordRules({
  id,
  rules,
  variant = 'plain',
  failedTone = 'danger',
}: PasswordRulesProps) {
  return (
    <ul
      id={id}
      aria-label="Password requirements"
      className={cn(
        'flex flex-col',
        variant === 'boxed' ? 'gap-2 rounded-lg bg-canvas p-3' : 'gap-1.5',
      )}
    >
      {rules.map(({ label, state }) => {
        const { Icon, icon, text, sr } =
          state === 'failed' ? { ...failedStyles[failedTone], sr: 'Not met' } : ruleStyles[state];
        return (
          <li key={label} className={cn('flex items-center gap-2 text-caption', text)}>
            <Icon aria-hidden className={cn('size-3.5 shrink-0', icon)} />
            <span className={cn(state === 'met' && variant === 'boxed' && 'text-fg')}>
              <span className="sr-only">{sr}: </span>
              {label}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
