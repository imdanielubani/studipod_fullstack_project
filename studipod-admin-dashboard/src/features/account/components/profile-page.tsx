'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Mail, UserRound } from 'lucide-react';
import { useState } from 'react';
import { useForm, type FieldErrors } from 'react-hook-form';

import { FULL_STATE_HEIGHT } from '@/components/shared/empty-state';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
import { AccountBody, AccountPage, enter } from './account-layout';
import { AccountLoadError } from './account-load-error';
import {
  AccessSection,
  AccessSectionSkeleton,
  ProfileHeader,
  ProfileHeaderSkeleton,
} from './profile-summary';
import { SettingsSection, SettingsSectionSkeleton } from './settings-section';

const FORM_FIELDS: ReadonlyArray<keyof ProfileFormValues> = [
  'firstName',
  'lastName',
  'displayName',
  'jobTitle',
  'phone',
];

/**
 * My profile: the profile header (photo, roles, key facts), the personal details
 * form, and what you have access to.
 */
export function ProfilePage() {
  const profile = useAccountProfile();

  return (
    <AccountPage tab="profile">
      {profile.isPending ? (
        <AccountBody tab="profile" header={<ProfileHeaderSkeleton />}>
          <ProfileFormSkeleton />
          <AccessSectionSkeleton />
          <p role="status" className="text-caption text-fg-tertiary">
            Loading your profile…
          </p>
        </AccountBody>
      ) : profile.isError ? (
        <AccountBody tab="profile">
          <Card className={cn('justify-center py-24', FULL_STATE_HEIGHT, enter().className)}>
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
        </AccountBody>
      ) : (
        <AccountBody tab="profile" header={<ProfileHeader profile={profile.data} {...enter(0)} />}>
          <PersonalDetailsForm profile={profile.data} />
          <AccessSection profile={profile.data} {...enter(2)} />
        </AccountBody>
      )}
    </AccountPage>
  );
}

function PersonalDetailsForm({ profile }: { profile: AccountProfile }) {
  const updateProfile = useUpdateProfile();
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
  const motion = enter(1);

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

      <Card style={motion.style} className={cn('gap-0 overflow-hidden p-0', motion.className)}>
        <SettingsSection
          variant="inset"
          icon={UserRound}
          title="Personal details"
          description="Shown to other admins in assignments and audit logs."
        >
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
        </SettingsSection>

        <SettingsSection
          variant="inset"
          icon={Mail}
          title="Contact"
          description="Where we reach you about your account and its security."
          className="border-t border-line"
        >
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
        </SettingsSection>

        {/* Phones: full-width buttons with Save on top. */}
        <div className="flex flex-col gap-3 border-t border-line bg-canvas px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p
            aria-live="polite"
            className={cn(
              'flex items-center gap-2 text-caption',
              isDirty ? 'font-medium text-warning-fg' : 'text-fg-tertiary',
            )}
          >
            {isDirty ? (
              <>
                <span aria-hidden className="size-2 shrink-0 rounded-full bg-icon-warning" />
                Unsaved changes
              </>
            ) : (
              'Changes are visible to other admins right away.'
            )}
          </p>
          <div className="flex flex-col-reverse gap-3 sm:flex-row">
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

function FieldSkeletons({ rows }: { rows: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 sm:gap-y-5">
      {Array.from({ length: rows * 2 }, (_, field) => (
        <div key={field} className="flex flex-col gap-2">
          <Skeleton className="h-2.5 w-24" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
    </div>
  );
}

function ProfileFormSkeleton() {
  return (
    <Card aria-hidden className="gap-0 overflow-hidden p-0">
      <SettingsSectionSkeleton variant="inset">
        <FieldSkeletons rows={2} />
      </SettingsSectionSkeleton>
      <SettingsSectionSkeleton variant="inset" className="border-t border-line">
        <FieldSkeletons rows={1} />
      </SettingsSectionSkeleton>
      <div className="flex justify-end gap-3 border-t border-line bg-canvas px-6 py-4">
        <Skeleton className="h-10 w-24 rounded-lg" />
        <Skeleton className="h-10 w-32 rounded-lg" />
      </div>
    </Card>
  );
}
