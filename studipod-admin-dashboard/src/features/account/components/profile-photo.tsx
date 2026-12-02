'use client';

import { Camera, LoaderCircle } from 'lucide-react';
import { useRef, type ChangeEvent } from 'react';

import { AvatarPhoto, initialsFromName } from '@/components/ui/avatar';
import { TextButton } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { cn } from '@/lib/utils';
import { isApiError } from '@/services/http/api-error';

import {
  ACCOUNT_ERROR_CODES,
  PROFILE_PHOTO_RULES,
  photoInvalidMetaSchema,
  type AccountProfile,
} from '../api/contract';
import { useRemovePhoto, useUploadPhoto } from '../api/queries';

const MAX_MEGABYTES = PROFILE_PHOTO_RULES.maxBytes / (1024 * 1024);
const FORMATS_HINT = 'Use a JPG, PNG or WebP image.';

const INVALID_PHOTO_MESSAGES = {
  NOT_AN_IMAGE: 'This file isn’t an image we can read. Try another photo.',
  UNSUPPORTED_FORMAT: FORMATS_HINT,
  TOO_SMALL: `Choose a photo at least ${PROFILE_PHOTO_RULES.minDimension} × ${PROFILE_PHOTO_RULES.minDimension} pixels.`,
} as const;

function photoProblem(title: string, description: string) {
  notify.error({ id: 'profile-photo-problem', title, description });
}

/** Checks done before uploading; the server checks again (and checks the contents). */
export function checkPhotoFile(file: File): string | null {
  if (!(PROFILE_PHOTO_RULES.acceptedTypes as ReadonlyArray<string>).includes(file.type)) {
    return FORMATS_HINT;
  }
  if (file.size > PROFILE_PHOTO_RULES.maxBytes) {
    return `Choose a photo of ${MAX_MEGABYTES} MB or less.`;
  }
  return null;
}

/** The 96px profile photo with change and remove actions. Shows initials without a photo. */
export function ProfilePhoto({ profile }: { profile: AccountProfile }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const upload = useUploadPhoto();
  const remove = useRemovePhoto();
  const isBusy = upload.isPending || remove.isPending;
  const photoUrl = profile.photoUrl ?? null;
  const actionLabel = photoUrl ? 'Change photo' : 'Add photo';

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Clear the input so choosing the same file again still triggers a change.
    event.target.value = '';
    if (!file) return;

    const problem = checkPhotoFile(file);
    if (problem) {
      photoProblem('We can’t use this photo', problem);
      return;
    }
    try {
      await upload.mutateAsync(file);
      notify.success({
        id: 'profile-photo-updated',
        title: 'Photo updated',
        description: 'Other admins will see it right away.',
      });
    } catch (error: unknown) {
      handleUploadError(error);
    }
  }

  async function handleRemove() {
    try {
      await remove.mutateAsync();
      notify.success({
        id: 'profile-photo-removed',
        title: 'Photo removed',
        description: 'Other admins will see your initials.',
      });
    } catch (error: unknown) {
      notifyRequestFailure(error);
    }
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative">
        <span
          aria-hidden
          className="relative grid size-24 place-items-center overflow-hidden rounded-full border-2 border-info-subtle bg-brand-soft text-[30px] leading-[38px] font-bold tracking-[-0.015em] text-link select-none"
        >
          {initialsFromName(profile.firstName, profile.lastName)}
          {photoUrl ? <AvatarPhoto key={photoUrl} src={photoUrl} sizes="96px" /> : null}
          <span
            className={cn(
              'absolute inset-0 grid place-items-center bg-overlay transition-opacity duration-200 ease-ui-out',
              isBusy ? 'opacity-100' : 'pointer-events-none opacity-0',
            )}
          >
            {/* Spins only while busy, so the hidden overlay costs nothing. */}
            <LoaderCircle className={cn('size-6 text-white', isBusy && 'animate-spin')} />
          </span>
        </span>
        <button
          type="button"
          aria-label={actionLabel}
          title={actionLabel}
          disabled={isBusy}
          onClick={() => inputRef.current?.click()}
          className="absolute top-16 left-16 grid size-8 place-items-center rounded-full border border-line bg-surface text-icon-strong shadow-elevation-sm transition-transform duration-150 ease-ui-out hover:scale-105 focus-visible:shadow-focus focus-visible:outline-none active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:scale-100"
        >
          <Camera aria-hidden className="size-4" />
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={PROFILE_PHOTO_RULES.acceptedTypes.join(',')}
          className="sr-only"
          tabIndex={-1}
          aria-label="Profile photo file"
          onChange={(event) => void handleFile(event)}
        />
      </div>
      <p role="status" className="sr-only">
        {upload.isPending
          ? 'Uploading your photo…'
          : remove.isPending
            ? 'Removing your photo…'
            : ''}
      </p>
      {photoUrl ? (
        <TextButton
          disabled={isBusy}
          onClick={() => void handleRemove()}
          className="text-caption text-fg-secondary"
        >
          Remove photo
        </TextButton>
      ) : null}
    </div>
  );
}

function handleUploadError(error: unknown) {
  if (!isApiError(error)) {
    notifyRequestFailure(error);
    return;
  }
  if (error.code === ACCOUNT_ERROR_CODES.photoTooLarge) {
    photoProblem('Photo too large', `Choose a photo of ${MAX_MEGABYTES} MB or less.`);
    return;
  }
  if (error.code === ACCOUNT_ERROR_CODES.photoInvalid) {
    const meta = photoInvalidMetaSchema.safeParse(error.meta);
    photoProblem(
      'We can’t use this photo',
      meta.success ? INVALID_PHOTO_MESSAGES[meta.data.reason] : FORMATS_HINT,
    );
    return;
  }
  if (error.code === ACCOUNT_ERROR_CODES.serviceUnavailable) {
    photoProblem(
      'Photo uploads are unavailable',
      'Photo uploads aren’t available right now. Please try again later.',
    );
    return;
  }
  notifyRequestFailure(error);
}
