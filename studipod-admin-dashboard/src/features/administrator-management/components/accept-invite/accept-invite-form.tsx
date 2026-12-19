'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { Clock, LoaderCircle, Lock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PasswordField } from '@/components/ui/text-field';
import { getPublicLinks } from '@/config/env';
import { passwordPolicyMetaSchema, type PasswordPolicyRule } from '@/features/authentication/api';
import {
  AuthHeading,
  BackToSignInLink,
  ContactSuperAdminLink,
  IconBadge,
  SecurityNote,
} from '@/features/authentication/components/auth-ui';
import {
  buildPasswordRules,
  PasswordRules,
  POLICY_MESSAGES,
} from '@/features/authentication/components/password-rules';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import {
  setPasswordSchema,
  type SetPasswordValues,
} from '@/features/authentication/schemas/auth-schemas';
import { useAuthFlowStore } from '@/features/authentication/session/auth-flow-store';
import { isApiError } from '@/services/http/api-error';

import { TEAM_ERROR_CODES as CODES, type InvitationInfo } from '../../api/contract';
import { loadInvitationsApi } from '../../api/index';

/** "Content Editor" or "Moderator and Feed Moderator". */
function roleList(roles: ReadonlyArray<string>): string {
  if (roles.length <= 1) return roles[0] ?? 'an administrator';
  return `${roles.slice(0, -1).join(', ')} and ${roles.at(-1)}`;
}

/**
 * The page an invitation email links to: checks the link, welcomes the person by name with
 * their role and who invited them, and lets them set their first password. They then sign
 * in normally (password and an emailed code).
 */
export function AcceptInviteForm({ token }: { token: string | null }) {
  const [isLinkInvalid, setIsLinkInvalid] = useState(false);

  // Keep the single-use token out of browser history once it has been read.
  useEffect(() => {
    if (token && window.location.search.includes('token=')) {
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
  }, [token]);
  const validation = useQuery({
    queryKey: ['auth', 'invitation', token],
    queryFn: async () => (await loadInvitationsApi()).validateInvitation(token ?? ''),
    enabled: Boolean(token),
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
  });

  const rejectedByServer =
    isLinkInvalid ||
    (isApiError(validation.error) && validation.error.code === CODES.resetLinkInvalid);

  if (!token || rejectedByServer) return <InvitationExpired />;

  if (validation.isPending) {
    return (
      <div role="status" className="flex items-center gap-2 text-body-md text-fg-secondary">
        <LoaderCircle aria-hidden className="size-4 animate-spin text-icon" />
        Checking your invitation…
      </div>
    );
  }

  if (validation.isError) {
    return (
      <div className="flex w-full max-w-[400px] flex-col gap-6">
        <BackToSignInLink />
        <Alert tone="error" title="We couldn’t check your invitation">
          Check your connection and try again.
        </Alert>
        <Button fullWidth onClick={() => void validation.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <SetFirstPassword
      token={token}
      invitation={validation.data}
      onLinkInvalid={() => setIsLinkInvalid(true)}
    />
  );
}

function SetFirstPassword({
  token,
  invitation,
  onLinkInvalid,
}: {
  token: string;
  invitation: InvitationInfo;
  onLinkInvalid: () => void;
}) {
  const router = useRouter();
  const [rejectedRule, setRejectedRule] = useState<PasswordPolicyRule | null>(null);
  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SetPasswordValues>({
    resolver: zodResolver(setPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });
  const [password = '', confirmPassword = ''] = useWatch({
    control,
    name: ['password', 'confirmPassword'],
  });
  const { rules, meetsClientRules } = buildPasswordRules(password, invitation.email, rejectedRule);
  const canSubmit = meetsClientRules && confirmPassword.length > 0;

  const onSubmit = handleSubmit(async (values) => {
    setRejectedRule(null);
    try {
      await (await loadInvitationsApi()).acceptInvitation(token, values.password);
      useAuthFlowStore.getState().setNotice('invite-accepted', invitation.email);
      router.replace('/sign-in');
    } catch (error: unknown) {
      if (isApiError(error) && error.code === CODES.resetLinkInvalid) {
        onLinkInvalid();
        return;
      }
      if (isApiError(error) && error.code === CODES.passwordPolicy) {
        const meta = passwordPolicyMetaSchema.safeParse(error.meta);
        const rule = meta.success ? meta.data.rule : null;
        setRejectedRule(rule);
        setError(
          'password',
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

  const invitedBy = invitation.invitedBy
    ? `${invitation.invitedBy} invited you`
    : 'You were invited';
  return (
    <div className="flex w-full max-w-[400px] flex-col gap-6">
      <AuthHeading
        overline="Welcome to StudiPod Admin"
        title={`Welcome, ${invitation.firstName}`}
        description={`${invitedBy} to join as ${roleList(invitation.roles)}. Choose a password for ${invitation.email} to get started.`}
      />
      <form noValidate onSubmit={onSubmit} className="flex w-full flex-col gap-6">
        <div className="flex w-full flex-col gap-4">
          <PasswordField
            label="Password"
            autoComplete="new-password"
            placeholder="Choose a password"
            leadingIcon={Lock}
            disabled={isSubmitting}
            autoFocus
            aria-describedby="password-rules"
            error={errors.password?.message}
            {...register('password', { onChange: () => setRejectedRule(null) })}
          />
          <PasswordField
            label="Confirm password"
            autoComplete="new-password"
            placeholder="Enter it again"
            leadingIcon={Lock}
            disabled={isSubmitting}
            error={errors.confirmPassword?.message}
            {...register('confirmPassword')}
          />
          <PasswordRules id="password-rules" rules={rules} />
        </div>
        <Button
          type="submit"
          fullWidth
          disabled={!canSubmit}
          isLoading={isSubmitting}
          loadingLabel="Setting your password…"
        >
          Set password
        </Button>
      </form>
      <SecurityNote>
        After this you sign in with your password and a code we email to your work address.
      </SecurityNote>
    </div>
  );
}

function InvitationExpired() {
  const { adminSupportEmail } = getPublicLinks();
  return (
    <div className="flex w-full max-w-[400px] flex-col gap-6">
      <BackToSignInLink />
      <IconBadge icon={Clock} tone="warning" size="lg" />
      <AuthHeading
        overline="Invitation"
        title="This invitation link doesn’t work"
        description="Invitation links work once and expire after 72 hours. Ask the person who invited you to send a new one."
      />
      <div className="flex flex-col gap-2">
        <p className="text-caption text-fg-tertiary">Need help?</p>
        <div>
          <ContactSuperAdminLink email={adminSupportEmail} />
        </div>
      </div>
    </div>
  );
}
