'use client';

import { useTranslations } from 'next-intl';
import { useState, type RefObject } from 'react';

import { Button } from '@/components/ui/button';
import { FieldMessage } from '@/components/ui/field-message';
import { Avatar } from '@/features/app-shell/components/avatar';

import type { PhotoProblem } from '../../lib/profile-answers';
import { PHOTO_MAX_BYTES, PHOTO_TYPES } from '../../lib/sample-settings';
import { Hint, TextButton } from '../settings-ui';

type ProfilePhotoProps = {
  photoUrl: string | null;
  initials: string;
  /** A JPG or PNG up to 5 MB was chosen (checked here first). */
  onChoose: (file: File) => void;
  onRemove: () => void;
  /** The hidden file input, so "Add photo" elsewhere on the page can open the picker. */
  inputRef: RefObject<HTMLInputElement | null>;
  /** While a photo is being saved or removed: the buttons wait. */
  busy?: 'uploading' | 'removing' | null;
  /** What the server said was wrong (or that it couldn't be reached). */
  problem?: PhotoProblem | null;
};

/** Why a chosen file can't be used, or null when it can. */
export function photoProblem(file: Pick<File, 'type' | 'size'>): 'type' | 'size' | null {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return 'type';
  return file.size > PHOTO_MAX_BYTES ? 'size' : null;
}

const PROBLEM_KEYS = {
  type: 'photoType',
  size: 'photoSize',
  small: 'photoTooSmall',
  upload: 'photoUploadFailed',
  remove: 'photoRemoveFailed',
} as const satisfies Record<PhotoProblem, string>;

/**
 * Profile photo row: the photo (or initials) with Upload, or Change and Remove once there is
 * one. The parent decides what choosing and removing do: with an API the photo is saved (the
 * server turns it upright and centre-crops it to a square); with the sample it only previews.
 */
export function ProfilePhoto({
  photoUrl,
  initials,
  onChoose,
  onRemove,
  inputRef,
  busy = null,
  problem: serverProblem = null,
}: ProfilePhotoProps) {
  const t = useTranslations('Settings.Profile');
  const [fileProblem, setFileProblem] = useState<'type' | 'size' | null>(null);
  const problem = fileProblem ?? serverProblem;
  const isBusy = busy !== null;

  const choose = (file: File | undefined) => {
    if (!file || isBusy) return;
    const issue = photoProblem(file);
    setFileProblem(issue);
    if (!issue) onChoose(file);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-4">
        {photoUrl ? (
          // The saved photo, or a local preview while it uploads: already sized, not optimised.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={photoUrl}
            src={photoUrl}
            alt={t('photoChosen')}
            aria-busy={busy === 'uploading' || undefined}
            className="size-18 shrink-0 animate-fade-in rounded-full object-cover transition-opacity duration-200 ease-out aria-busy:opacity-60"
          />
        ) : (
          <Avatar initials={initials} size={72} className="animate-fade-in" />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="text-body-md font-medium text-fg">
            {photoUrl ? t('photoChosen') : t('noPhoto')}
          </p>
          <Hint>{photoUrl ? t('photoChosenHint') : t('photoHint')}</Hint>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 @md:pl-22">
        <Button
          variant="secondary"
          size="md"
          onClick={() => inputRef.current?.click()}
          isLoading={busy === 'uploading'}
          loadingLabel={t('uploading')}
          disabled={isBusy}
        >
          {photoUrl ? t('change') : t('upload')}
        </Button>
        {photoUrl ? (
          <TextButton
            tone="danger"
            disabled={isBusy}
            onClick={() => {
              setFileProblem(null);
              onRemove();
            }}
          >
            {busy === 'removing' ? t('removing') : t('remove')}
          </TextButton>
        ) : null}
        <input
          ref={inputRef}
          type="file"
          accept={PHOTO_TYPES.join(',')}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            choose(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </div>
      {problem ? <FieldMessage>{t(PROBLEM_KEYS[problem])}</FieldMessage> : null}
    </div>
  );
}
