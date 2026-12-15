'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { initialsOf } from '@/features/app-shell/lib/shell-data';
import { loadOnboardingApi, type OnboardingProgress } from '@/features/onboarding/api';
import { onboardingKeys } from '@/features/onboarding/hooks/use-onboarding';
import { useSessionStore } from '@/stores/session-store';

import { applySaved } from '../../hooks/use-own-profile';
import { photoProblemOf, type PhotoProblem } from '../../lib/profile-answers';
import { useSettingsStore } from '../../lib/settings-store';
import { SettingsCard, useSettingsToast } from '../settings-ui';
import { CompletionCard } from './profile-fields';
import { ProfilePhoto } from './profile-photo';

type Busy = 'uploading' | 'removing' | null;

/**
 * The completion card, then the Profile card with the photo row and `children` (the form).
 * Upload and Change save the photo at once (`PUT /onboarding/photo`); the chosen file
 * previews while it uploads and the previous photo comes back if it can't be saved. Remove
 * (`DELETE /onboarding/photo`) shows the initials at once and puts the photo back if it
 * fails. The new photo shows in the app shell, Find partners and Messages straight away.
 */
export function LiveProfilePhoto({
  progress,
  titleId,
  children,
}: {
  progress: OnboardingProgress;
  titleId: string;
  children: ReactNode;
}) {
  const t = useTranslations('Settings.Profile');
  const queryClient = useQueryClient();
  const toast = useSettingsToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [problem, setProblem] = useState<PhotoProblem | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const candidate = useSessionStore((state) => state.session?.candidate ?? null);
  const personal = useSettingsStore((state) => state.personal);
  const initials = candidate
    ? initialsOf(candidate.firstName, candidate.lastName)
    : initialsOf(personal.firstName, personal.lastName);

  // A preview still showing when the page goes away is released.
  const previewRef = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    [],
  );
  const showPreview = (url: string | null) => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = url;
    setPreview(url);
  };

  const upload = async (file: File) => {
    setProblem(null);
    setBusy('uploading');
    showPreview(URL.createObjectURL(file));
    try {
      const saved = await (await loadOnboardingApi()).uploadPhoto(file);
      applySaved(queryClient, saved, 'photo');
      toast(
        'settings-photo',
        t('photoAddedTitle'),
        t('photoSavedBody', { percent: saved.completion }),
      );
    } catch (error) {
      setProblem(photoProblemOf(error));
    } finally {
      showPreview(null);
      setBusy(null);
    }
  };

  const remove = async () => {
    const before = queryClient.getQueryData<OnboardingProgress>(onboardingKeys.progress);
    setProblem(null);
    setBusy('removing');
    await queryClient.cancelQueries({ queryKey: onboardingKeys.progress });
    if (before) {
      queryClient.setQueryData<OnboardingProgress>(onboardingKeys.progress, {
        ...before,
        hasPhoto: false,
        photoUrl: null,
      });
    }
    try {
      const saved = await (await loadOnboardingApi()).removePhoto();
      applySaved(queryClient, saved, 'photo');
      toast('settings-photo', t('photoRemovedTitle'), t('photoRemovedBody'));
    } catch {
      // Back to the photo the server still has.
      if (before) queryClient.setQueryData(onboardingKeys.progress, before);
      setProblem('remove');
    } finally {
      setBusy(null);
    }
  };

  const photoUrl = preview ?? progress.photoUrl ?? null;

  return (
    <>
      {progress.hasPhoto || preview ? null : (
        <CompletionCard
          percent={progress.completion}
          onAddPhoto={() => inputRef.current?.click()}
        />
      )}
      <SettingsCard title={t('title')} subtitle={t('subtitle')} titleId={titleId}>
        <ProfilePhoto
          photoUrl={photoUrl}
          initials={initials}
          onChoose={(file) => void upload(file)}
          onRemove={() => void remove()}
          inputRef={inputRef}
          busy={busy}
          problem={problem}
        />
        {children}
      </SettingsCard>
    </>
  );
}
