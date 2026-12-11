'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, Lock, X } from 'lucide-react';
import { useId, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { IconCircle } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { PasswordField } from '@/components/ui/text-field';
import {
  attemptsMetaSchema,
  passwordPolicyMetaSchema,
  type PasswordPolicyRule,
} from '@/features/authentication/api/contract';
import {
  buildPasswordRules,
  PasswordRules,
  POLICY_MESSAGES,
} from '@/features/authentication/components/password-rules';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  SPECIAL_CHARACTER_PATTERN,
  UPPERCASE_PATTERN,
} from '@/features/authentication/schemas/auth-schemas';
import { cn } from '@/lib/utils';
import { isApiError } from '@/services/http/api-error';

import { ACCOUNT_ERROR_CODES } from '../api/contract';
import { useChangePassword } from '../api/queries';

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.'),
    newPassword: z
      .string()
      .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters.`)
      .max(PASSWORD_MAX_LENGTH, `Use at most ${PASSWORD_MAX_LENGTH} characters.`)
      .regex(UPPERCASE_PATTERN, 'Include at least one uppercase letter.')
      .regex(
        SPECIAL_CHARACTER_PATTERN,
        'Include at least one special character, such as ! @ # or -.',
      ),
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((values) => values.newPassword !== values.currentPassword, {
    path: ['newPassword'],
    message: 'Choose a password that’s different from your current one.',
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'These passwords don’t match.',
  });
type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

type ChangePasswordDialogProps = {
  open: boolean;
  email: string;
  onClose: () => void;
  /** Called after the password changed, with how many other sessions were signed out. */
  onChanged: (otherSessionsSignedOut: number) => void;
};

/** Centred dialog to change the signed-in administrator's password. */
export function ChangePasswordDialog({
  open,
  email,
  onClose,
  onChanged,
}: ChangePasswordDialogProps) {
  const titleId = useId();
  const descriptionId = useId();

  return (
    <Modal
      open={open}
      labelledBy={titleId}
      describedBy={descriptionId}
      onDismiss={onClose}
      className={cn(
        'max-w-[480px] p-0',
        // Phones: a bottom sheet across the full width, rounded at the top only.
        'max-sm:mt-auto max-sm:mb-0 max-sm:w-full max-sm:max-w-full max-sm:rounded-b-none',
        'max-sm:open:slide-in-from-bottom-8',
      )}
    >
      <ChangePasswordForm
        email={email}
        titleId={titleId}
        descriptionId={descriptionId}
        onClose={onClose}
        onChanged={onChanged}
      />
    </Modal>
  );
}

function ChangePasswordForm({
  email,
  titleId,
  descriptionId,
  onClose,
  onChanged,
}: Omit<ChangePasswordDialogProps, 'open'> & { titleId: string; descriptionId: string }) {
  const changePassword = useChangePassword();
  const [rejectedRule, setRejectedRule] = useState<PasswordPolicyRule | null>(null);
  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });
  const [currentPassword = '', newPassword = '', confirmPassword = ''] = useWatch({
    control,
    name: ['currentPassword', 'newPassword', 'confirmPassword'],
  });
  const { rules, meetsClientRules } = buildPasswordRules(newPassword, email, rejectedRule);
  const canSubmit = currentPassword.length > 0 && meetsClientRules && confirmPassword.length > 0;

  const onSubmit = handleSubmit(async (values) => {
    setRejectedRule(null);
    try {
      const result = await changePassword.mutateAsync({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      onChanged(result.otherSessionsSignedOut);
    } catch (error: unknown) {
      if (!isApiError(error)) {
        notifyRequestFailure(error);
        return;
      }
      if (error.code === ACCOUNT_ERROR_CODES.invalidCredentials) {
        const meta = attemptsMetaSchema.safeParse(error.meta);
        const left = meta.success ? meta.data.attemptsRemaining : null;
        const attempts =
          left === null
            ? ''
            : ` ${left === 1 ? '1 attempt' : `${left} attempts`} left before a 15-minute lock.`;
        setError(
          'currentPassword',
          { type: 'server', message: `Current password is incorrect.${attempts}` },
          { shouldFocus: true },
        );
        return;
      }
      if (error.code === ACCOUNT_ERROR_CODES.accountLocked) {
        setError(
          'currentPassword',
          {
            type: 'server',
            message: 'Too many incorrect attempts. Try again in 15 minutes.',
          },
          { shouldFocus: true },
        );
        return;
      }
      if (error.code === ACCOUNT_ERROR_CODES.passwordPolicy) {
        const meta = passwordPolicyMetaSchema.safeParse(error.meta);
        const rule = meta.success ? meta.data.rule : null;
        setRejectedRule(rule);
        setError(
          'newPassword',
          {
            type: 'server',
            message: rule ? POLICY_MESSAGES[rule] : 'Choose a different password.',
          },
          { shouldFocus: true },
        );
        return;
      }
      notifyRequestFailure(error);
    }
  });

  return (
    <form noValidate onSubmit={onSubmit}>
      <div className="flex items-start gap-3 px-6 pt-6 pb-5">
        <IconCircle icon={KeyRound} size={40} tone="brand" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id={titleId} className="text-h3 font-semibold text-fg">
            Change password
          </h2>
          <p id={descriptionId} className="text-body-md text-fg-secondary">
            Your other sessions will be signed out when you save.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mt-1 -mr-2 grid size-8 shrink-0 place-items-center rounded-md text-icon hover:bg-subtle hover:text-icon-strong focus-visible:shadow-focus focus-visible:outline-none"
        >
          <X aria-hidden className="size-[18px]" />
        </button>
      </div>

      <div className="flex flex-col gap-4 px-6 pb-6">
        <PasswordField
          label="Current password"
          autoComplete="current-password"
          leadingIcon={Lock}
          disabled={isSubmitting}
          autoFocus
          error={errors.currentPassword?.message}
          {...register('currentPassword')}
        />
        <div className="flex flex-col gap-3">
          <PasswordField
            label="New password"
            autoComplete="new-password"
            leadingIcon={Lock}
            disabled={isSubmitting}
            aria-describedby="change-password-rules"
            error={errors.newPassword?.message}
            {...register('newPassword', { onChange: () => setRejectedRule(null) })}
          />
          <StrengthMeter metCount={rules.filter((rule) => rule.state === 'met').length} />
          <PasswordRules
            id="change-password-rules"
            rules={rules}
            variant="boxed"
            failedTone="warning"
          />
        </div>
        <PasswordField
          label="Confirm new password"
          autoComplete="new-password"
          leadingIcon={Lock}
          disabled={isSubmitting}
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
      </div>

      {/* Phones: two equal buttons with Update first; larger screens: right-aligned. */}
      <div className="flex gap-3 border-t border-line px-6 py-4 sm:justify-end">
        <Button
          variant="secondary"
          onClick={onClose}
          disabled={isSubmitting}
          className="flex-1 sm:flex-none"
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={!canSubmit}
          isLoading={isSubmitting}
          loadingLabel="Updating…"
          className="flex-1 max-sm:order-first sm:flex-none"
        >
          Update password
        </Button>
      </div>
    </form>
  );
}

const STRENGTH_LEVELS = [
  { label: 'Too weak', bar: 'bg-icon-danger', text: 'text-danger-fg' },
  { label: 'Weak', bar: 'bg-icon-danger', text: 'text-danger-fg' },
  { label: 'Fair', bar: 'bg-icon-warning', text: 'text-warning-fg' },
  { label: 'Strong', bar: 'bg-icon-success', text: 'text-success-fg' },
  { label: 'Very strong', bar: 'bg-icon-success', text: 'text-success-fg' },
] as const;

/** Four-segment strength bar: one segment per password rule met. */
function StrengthMeter({ metCount }: { metCount: number }) {
  const level =
    STRENGTH_LEVELS[Math.min(metCount, STRENGTH_LEVELS.length - 1)] ?? STRENGTH_LEVELS[0];
  return (
    <div className="flex flex-col gap-1.5">
      <div aria-hidden className="flex gap-1">
        {[0, 1, 2, 3].map((segment) => (
          <span
            key={segment}
            className={cn('h-1 flex-1 rounded-full', segment < metCount ? level.bar : 'bg-line')}
          />
        ))}
      </div>
      <p className="flex justify-between text-caption">
        <span className="text-fg-secondary">Strength</span>
        <span className={cn('font-medium', metCount === 0 ? 'text-fg-tertiary' : level.text)}>
          {metCount === 0 ? 'Not rated yet' : level.label}
        </span>
      </p>
    </div>
  );
}
