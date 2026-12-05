'use client';

import { useTranslations } from 'next-intl';
import { useState, type RefObject } from 'react';

import { Button } from '@/components/ui/button';
import { FieldMessage } from '@/components/ui/field-message';
import { Avatar } from '@/features/app-shell/components/avatar';

import { PHOTO_MAX_BYTES, PHOTO_TYPES } from '../../lib/sample-settings';
import { Hint, TextButton } from '../settings-ui';

type ProfilePhotoProps = {
  photoUrl: string | null;
  initials: string;
  onChange: (photoUrl: string | null) => void;
  /** The hidden file input, so "Add photo" elsewhere on the page can open the picker. */
  inputRef: RefObject<HTMLInputElement | null>;
};

/** Why a chosen file can't be used, or null when it can. */
export function photoProblem(file: Pick<File, 'type' | 'size'>): 'type' | 'size' | null {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return 'type';
  return file.size > PHOTO_MAX_BYTES ? 'size' : null;
}

/**
 * Profile photo row: the photo (or initials) with Upload, or Change and Remove once there is
 * one. The image only previews in this browser; nothing is uploaded.
 */
export function ProfilePhoto({ photoUrl, initials, onChange, inputRef }: ProfilePhotoProps) {
  const t = useTranslations('Settings.Profile');
  const [problem, setProblem] = useState<'type' | 'size' | null>(null);

  const choose = (file: File | undefined) => {
    if (!file) return;
    const issue = photoProblem(file);
    setProblem(issue);
    if (issue) return;
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    onChange(URL.createObjectURL(file));
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-4">
        {photoUrl ? (
          // A local preview (object URL) of the chosen file, not an optimisable asset.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photoUrl}
            alt={t('photoChosen')}
            className="size-18 shrink-0 animate-fade-in rounded-full object-cover"
          />
        ) : (
          <Avatar initials={initials} size={72} />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="text-body-md font-medium text-fg">
            {photoUrl ? t('photoChosen') : t('noPhoto')}
          </p>
          <Hint>{photoUrl ? t('photoChosenHint') : t('photoHint')}</Hint>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 @md:pl-22">
        <Button variant="secondary" size="md" onClick={() => inputRef.current?.click()}>
          {photoUrl ? t('change') : t('upload')}
        </Button>
        {photoUrl ? (
          <TextButton
            tone="danger"
            onClick={() => {
              URL.revokeObjectURL(photoUrl);
              setProblem(null);
              onChange(null);
            }}
          >
            {t('remove')}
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
      {problem ? (
        <FieldMessage>{problem === 'type' ? t('photoType') : t('photoSize')}</FieldMessage>
      ) : null}
    </div>
  );
}
