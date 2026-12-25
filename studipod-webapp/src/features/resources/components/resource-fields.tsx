'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { FieldMessage } from '@/components/ui/field-message';
import { TextField } from '@/components/ui/text-field';
import { TEXTAREA } from '@/features/matching/components/partner-bits';
import { cn } from '@/lib/utilities/cn';

import { RESOURCE_RULES } from '../api';

/** Title and description, shared by Add resource and Edit resource. */
export function TitleAndDescription({
  title,
  description,
  titleError,
  descriptionError,
  onTitle,
  onDescription,
}: {
  title: string;
  description: string;
  titleError: string | null;
  descriptionError: string | null;
  onTitle: (value: string) => void;
  onDescription: (value: string) => void;
}) {
  const t = useTranslations('Resources.add');
  const descriptionId = useId();
  const counterId = useId();
  const errorId = useId();
  return (
    <>
      <TextField
        label={t('titleLabel')}
        value={title}
        maxLength={RESOURCE_RULES.titleMax}
        error={titleError ?? undefined}
        onChange={(event) => onTitle(event.target.value)}
        autoComplete="off"
        name="title"
      />
      <div className="flex flex-col gap-2">
        <label htmlFor={descriptionId} className="text-body-md font-medium text-fg">
          {t('descriptionLabel')}
        </label>
        <textarea
          id={descriptionId}
          value={description}
          maxLength={RESOURCE_RULES.descriptionMax}
          aria-invalid={descriptionError ? true : undefined}
          aria-describedby={cn(counterId, descriptionError && errorId)}
          onChange={(event) => onDescription(event.target.value)}
          className={cn(TEXTAREA, 'h-[96px]', descriptionError && 'border-danger')}
        />
        <div className="flex items-start justify-between gap-3">
          {descriptionError ? (
            <FieldMessage id={errorId} className="w-auto flex-1">
              {descriptionError}
            </FieldMessage>
          ) : (
            <span />
          )}
          <span id={counterId} className="shrink-0 text-caption text-fg-tertiary">
            {t('counter', { count: description.length, max: RESOURCE_RULES.descriptionMax })}
          </span>
        </div>
      </div>
    </>
  );
}

export const isTitleValid = (title: string) => title.trim().length >= RESOURCE_RULES.titleMin;
