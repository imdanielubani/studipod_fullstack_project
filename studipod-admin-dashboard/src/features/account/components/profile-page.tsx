'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { UserRound } from 'lucide-react';
import { useId, useState } from 'react';
import { useForm, type FieldErrors } from 'react-hook-form';

import { FULL_STATE_HEIGHT } from '@/components/shared/empty-state';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { useSessionStore } from '@/features/authentication/session/session-store';
import { cn } from '@/lib/utils';
import { isApiError } from '@/services/http/api-error';

import { ACCOUNT_ERROR_CODES, type AccountProfile } from '../api/contract';
import { useAccountProfile, useUpdateProfile } from '../api/queries';
import {
  describeServerIssue,
  formValuesFromProfile,
  profileFormSchema,
  profileUpdateFromValues,
  type ProfileFormValues,
} from '../schemas/profile-schema';
import { AccountColumns, AccountPage, AccountTabs } from './account-layout';
import { AccountLoadError } from './account-load-error';
import {
  AccessCard,
  AccessCardSkeleton,
  IdentityCard,
  IdentityCardSkeleton,
} from './profile-summary';

const FORM_FIELDS: ReadonlyArray<keyof ProfileFormValues> = [
  'firstName',
  'lastName',
  'displayName',
  'jobTitle',
  'phone',
];

/**
 * My profile: the identity card (photo, roles, key facts), the personal details form,
 * and what you have access to.
 */
export function ProfilePage() {
  const profile = useAccountProfile();

  return (
    <AccountPage tab="profile">
      {profile.isPending ? (
        <AccountColumns
          tabs={<AccountTabs active="profile" />}
          identity={<IdentityCardSkeleton />}
          aside={<AccessCardSkeleton />}
        >
          <PersonalDetailsSkeleton />
          <p role="status" className="text-caption text-fg-tertiary">
            Loading your profile…
          </p>
        </AccountColumns>
      ) : profile.isError ? (
        <div className="flex flex-col gap-6">
          <AccountTabs active="profile" />
          <Card className={cn('justify-center py-24', FULL_STATE_HEIGHT)}>
            <AccountLoadError
              title="We couldn’t load your profile"
              describe={(reference) =>
                reference
                  ? `Check your connection and try again. If it keeps happening, quote reference ${reference}.`
                  : 'Check your connection and try again. If it keeps happening, contact a Super Admin.'
              }
              error={profile.error}
              onRetry={() => void profile.refetch()}
              isRetrying={profile.isFetching}
            />
          </Card>
        </div>
      ) : (
        <AccountColumns
          tabs={<AccountTabs active="profile" />}
          identity={<IdentityCard profile={profile.data} />}
          aside={<AccessCard profile={profile.data} />}
        >
          <PersonalDetailsForm profile={profile.data} />
        </AccountColumns>
      )}
    </AccountPage>
  );
}

function PersonalDetailsForm({ profile }: { profile: AccountProfile }) {
  const updateProfile = useUpdateProfile();
  const contactHeadingId = useId();
  const [problemCount, setProblemCount] = useState<number | null>(null);
  const [isJustSaved, setIsJustSaved] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema(profile.phoneMasked)),
    defaultValues: formValuesFromProfile(profile),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });

  const showSetupHint = !problemCount && (!profile.displayName || !profile.phoneMasked);

  const onInvalid = (fieldErrors: FieldErrors<ProfileFormValues>) => {
    setProblemCount(Object.keys(fieldErrors).length);
  };

  const onSubmit = handleSubmit(async (values) => {
    setProblemCount(null);
    try {
      const saved = await updateProfile.mutateAsync(
        profileUpdateFromValues(values, profile.phoneMasked),
      );
      // The sidebar and account menu show the session's name.
      useSessionStore.setState((state) =>
        state.administrator
          ? {
              administrator: {
                ...state.administrator,
                firstName: saved.firstName,
                lastName: saved.lastName,
              },
            }
          : {},
      );
      reset(formValuesFromProfile(saved));
      setIsJustSaved(true);
      notify.success({
        id: 'profile-updated',
        title: 'Profile updated',
        description: 'Other admins will see your changes right away.',
      });
    } catch (error: unknown) {
      if (isApiError(error) && error.code === ACCOUNT_ERROR_CODES.validation) {
        const known = error.fieldErrors.filter(
          (
            item,
          ): item is typeof item & {
            field: keyof ProfileFormValues;
          } => FORM_FIELDS.includes(item.field as keyof ProfileFormValues),
        );
        if (known.length > 0) {
          known.forEach(({ field, issue }, index) =>
            setError(
              field,
              { type: 'server', message: describeServerIssue(issue) },
              { shouldFocus: index === 0 },
            ),
          );
          setProblemCount(known.length);
          return;
        }
      }
      notifyRequestFailure(error);
    }
  }, onInvalid);

  const cancel = () => {
    reset(formValuesFromProfile(profile));
    setProblemCount(null);
  };

  const field = (name: keyof ProfileFormValues) =>
    register(name, { onChange: () => setIsJustSaved(false) });

  const saveLabel = isJustSaved && !isDirty ? 'Saved' : 'Save changes';

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-6">
      {problemCount ? (
        <Alert tone="error" title="We couldn’t save your profile">
          {`Fix the ${problemCount === 1 ? 'highlighted field' : `${problemCount} highlighted fields`}, then save again. Nothing else was changed.`}
        </Alert>
      ) : showSetupHint ? (
        <Alert tone="info" title="Finish setting up your profile">
          {setupHint(profile)}
        </Alert>
      ) : null}

      <Card className="gap-6">
        <CardHeader
          icon={UserRound}
          title="Personal details"
          subtitle="Shown to other admins in assignments and audit logs"
        />

        <div className="grid gap-4 sm:grid-cols-2 sm:gap-x-4 sm:gap-y-5">
          <TextField
            label="First name"
            autoComplete="given-name"
            disabled={isSubmitting}
            error={errors.firstName?.message}
            {...field('firstName')}
          />
          <TextField
            label="Last name"
            autoComplete="family-name"
            disabled={isSubmitting}
            error={errors.lastName?.message}
            {...field('lastName')}
          />
          <TextField
            label="Display name"
            autoComplete="nickname"
            placeholder={`e.g. ${profile.firstName} ${profile.lastName}`}
            helper="Shown in queues and on notes."
            disabled={isSubmitting}
            error={errors.displayName?.message}
            {...field('displayName')}
          />
          <TextField
            label="Job title"
            autoComplete="organization-title"
            placeholder="e.g. Platform Lead"
            helper="Optional."
            disabled={isSubmitting}
            error={errors.jobTitle?.message}
            {...field('jobTitle')}
          />
        </div>

        <div
          role="group"
          aria-labelledby={contactHeadingId}
          className="flex min-w-0 flex-col gap-4 border-t border-line pt-6"
        >
          <h3 id={contactHeadingId} className="text-body-md font-semibold text-fg">
            Contact
          </h3>
          <div className="grid gap-4 sm:grid-cols-2 sm:gap-x-4 sm:gap-y-5">
            <TextField
              label="Work email"
              type="email"
              value={profile.email}
              readOnly
              disabled
              helper={
                <span className="text-fg-disabled">
                  Managed by Super Admins. Contact security to change it.
                </span>
              }
            />
            <TextField
              label="Phone (for security alerts)"
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              placeholder="+234 …"
              helper="Only used for critical security alerts."
              disabled={isSubmitting}
              error={errors.phone?.message}
              {...field('phone')}
              onFocus={(event) => {
                // The saved number is masked: typing replaces it rather than editing the dots.
                if (profile.phoneMasked && event.currentTarget.value === profile.phoneMasked) {
                  event.currentTarget.select();
                }
              }}
            />
          </div>
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:justify-end">
          <Button
            variant="secondary"
            onClick={cancel}
            disabled={!isDirty || isSubmitting}
            className="w-full sm:w-auto"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={!isDirty}
            isLoading={isSubmitting}
            loadingLabel="Saving…"
            className="w-full sm:w-auto"
          >
            {saveLabel}
          </Button>
        </div>
      </Card>
    </form>
  );
}

function setupHint(profile: AccountProfile): string {
  if (!profile.displayName && !profile.phoneMasked) {
    return 'Add a display name and a phone number so other admins recognise you and we can reach you about security.';
  }
  if (!profile.displayName) return 'Add a display name so other admins recognise you.';
  return 'Add a phone number so we can reach you about security.';
}

function PersonalDetailsSkeleton() {
  return (
    <Card className="gap-6">
      <div className="flex items-center gap-3">
        <Skeleton className="size-9 rounded-full" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-3 w-40" />
          <Skeleton className="h-2.5 w-60" />
        </div>
      </div>
      {[0, 1, 2].map((row) => (
        <div key={row} className="grid gap-4 sm:grid-cols-2">
          {[0, 1].map((column) => (
            <div key={column} className="flex flex-col gap-2">
              <Skeleton className="h-2.5 w-24" />
              <Skeleton className="h-10 w-full" />
            </div>
          ))}
        </div>
      ))}
    </Card>
  );
}
