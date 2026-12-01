'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, type DragEvent } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { notify } from '@/components/ui/toast';
import { isApiError } from '@/lib/api/api-error';
import { cn } from '@/lib/utilities/cn';

import { ONBOARDING_ERROR_CODES, loadOnboardingApi, type OnboardingProgress } from '../../api';
import { onboardingKeys } from '../../hooks/use-onboarding';

export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = ['image/jpeg', 'image/png'] as const;

type PhotoProblem = 'too-large' | 'wrong-type' | 'upload';
type ChosenPhoto = { file: File; url: string };

/** Client-side check before anything is sent: JPG or PNG, up to 5 MB. */
export function checkPhoto(file: File): PhotoProblem | null {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return 'wrong-type';
  if (file.size > PHOTO_MAX_BYTES) return 'too-large';
  return null;
}

function problemFromError(error: unknown): PhotoProblem {
  if (isApiError(error) && error.code === ONBOARDING_ERROR_CODES.photoTooLarge) return 'too-large';
  if (isApiError(error) && error.code === ONBOARDING_ERROR_CODES.photoUnsupported) {
    return 'wrong-type';
  }
  return 'upload';
}

type PhotoDialogProps = {
  open: boolean;
  onClose: () => void;
};

/**
 * Add a profile photo (design 26:1041; phones 26:2185): a 460px popup on tablet and desktop,
 * a bottom sheet on phones. The drop zone opens the file picker and accepts a dropped
 * photo; the chosen photo pops in as a round preview. Photos that are too large or not
 * JPG/PNG show the danger alert and a red dashed border. Saving updates the profile, closes
 * the dialog and confirms with a toast.
 *
 * Mount it with a new `key` for every opening so each one starts empty.
 */
export function PhotoDialog({ open, onClose }: PhotoDialogProps) {
  const t = useTranslations('Onboarding.Finish.Photo');
  const queryClient = useQueryClient();
  const titleId = useId();
  const bodyId = useId();
  const hintId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const urlRef = useRef<string | null>(null);
  const [photo, setPhoto] = useState<ChosenPhoto | null>(null);
  const [problem, setProblem] = useState<PhotoProblem | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  // The preview URL is released when the dialog goes away.
  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  const replacePhoto = (next: ChosenPhoto | null) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = next?.url ?? null;
    setPhoto(next);
  };

  const upload = useMutation({
    mutationFn: async (file: File) => (await loadOnboardingApi()).uploadPhoto(file),
    onSuccess: (progress: OnboardingProgress) => {
      queryClient.setQueryData(onboardingKeys.progress, progress);
      onClose();
      notify.success({
        id: 'photo-added',
        title: t('toastTitle'),
        description: t('toastBody', { percent: progress.completion }),
        dismissLabel: t('dismiss'),
      });
    },
    onError: (error) => {
      const issue = problemFromError(error);
      setProblem(issue);
      // The server refused the file itself: it has to be chosen again.
      if (issue !== 'upload') replacePhoto(null);
    },
  });

  const choose = (file: File | undefined) => {
    if (!file || upload.isPending) return;
    const issue = checkPhoto(file);
    setProblem(issue);
    replacePhoto(issue ? null : { file, url: URL.createObjectURL(file) });
  };

  const onDrop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setIsDragOver(false);
    choose(event.dataTransfer.files[0]);
  };

  const isFileProblem = problem === 'too-large' || problem === 'wrong-type';
  const alertTitle =
    problem === 'too-large'
      ? t('tooLargeTitle')
      : problem === 'wrong-type'
        ? t('wrongTypeTitle')
        : t('uploadErrorTitle');

  return (
    <Dialog
      open={open}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={upload.isPending ? undefined : onClose}
      className="md:w-[460px]"
      contentClassName="pb-[max(32px,env(safe-area-inset-bottom))] md:pb-6"
    >
      <div className="flex flex-col gap-2">
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {t('title')}
        </h2>
        <p id={bodyId} className="text-body-md text-fg-secondary">
          {t('body')}
        </p>
      </div>

      {problem ? (
        <Alert tone="danger" title={alertTitle}>
          {isFileProblem ? t('errorBody') : t('uploadErrorBody')}
        </Alert>
      ) : null}

      <input
        ref={inputRef}
        type="file"
        accept={PHOTO_TYPES.join(',')}
        tabIndex={-1}
        aria-hidden
        className="hidden"
        data-testid="photo-input"
        onChange={(event) => {
          choose(event.target.files?.[0]);
          // Choosing the same file again should still trigger a change.
          event.target.value = '';
        }}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={onDrop}
        disabled={upload.isPending}
        aria-describedby={hintId}
        className={cn(
          'flex w-full cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed bg-canvas px-6 py-8 text-center',
          'transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-progress',
          isDragOver
            ? 'border-focus bg-brand-soft'
            : isFileProblem
              ? 'border-danger'
              : 'border-line-strong hover:border-focus',
        )}
      >
        {photo ? (
          <Image
            src={photo.url}
            alt={t('previewAlt')}
            width={96}
            height={96}
            unoptimized
            className="size-24 animate-pop rounded-full object-cover"
          />
        ) : (
          <span aria-hidden className="grid size-12 place-items-center rounded-full bg-brand-soft">
            <Image
              src="/icons/onboarding/upload-24-brand.svg"
              alt=""
              width={24}
              height={24}
              unoptimized
            />
          </span>
        )}
        {photo ? (
          <span className="text-body-md font-medium text-link">{t('change')}</span>
        ) : (
          <span className="text-body-md text-fg-secondary">
            <span className="hidden md:inline">
              {t('dropPrefix')} <span className="font-medium text-link">{t('dropAction')}</span>
            </span>
            <span className="md:hidden">
              {t('tapPrefix')} <span className="font-medium text-link">{t('tapAction')}</span>
            </span>
          </span>
        )}
        <span id={hintId} className="text-caption text-fg-tertiary">
          {t('hint')}
        </span>
      </button>

      <DialogActions>
        <Button variant="secondary" onClick={onClose} disabled={upload.isPending}>
          {t('cancel')}
        </Button>
        <Button
          disabled={!photo}
          isLoading={upload.isPending}
          loadingLabel={t('saving')}
          onClick={() => {
            if (!photo) return;
            setProblem(null);
            upload.mutate(photo.file);
          }}
        >
          {t('save')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
