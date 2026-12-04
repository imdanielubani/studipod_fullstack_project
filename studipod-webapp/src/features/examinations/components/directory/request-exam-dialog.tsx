'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useId, useRef, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { countryName } from '@/features/onboarding/components/exam/exam-format';
import { DEFAULT_COUNTRIES } from '@/features/onboarding/components/location/location-data';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';

import { EXAM_CATEGORIES, type ExamCategory } from '../../lib/directory-exams';

/** Shortest and longest exam name accepted; anything else is a typo or a paste. */
const NAME_MIN = 2;
const NAME_MAX = 120;
const DETAILS_MAX = 500;

export type ExamRequest = {
  category: ExamCategory;
  country: string;
  name: string;
  details: string;
};

type RequestExamDialogProps = {
  open: boolean;
  onClose: () => void;
  /** Prefills: the current category filter, the country filter (or home) and the search. */
  initialCategory: ExamCategory;
  initialCountry: string;
  initialName: string;
  onSent: (request: ExamRequest) => void;
};

/**
 * Request an exam (design "Request an exam (popup)" / "(sheet)"). Category → Country →
 * Exam name, plus "Anything else?" on tablet and desktop. Phones get a sheet with Send
 * on top. Candidates can't add exams themselves; the request is for StudiPod to review.
 */
export function RequestExamDialog({ open, onClose, ...formProps }: RequestExamDialogProps) {
  const titleId = useId();
  return (
    <Dialog
      open={open}
      labelledBy={titleId}
      onDismiss={onClose}
      className="md:w-[460px]"
      contentClassName="pb-[max(24px,env(safe-area-inset-bottom))] md:pb-6"
    >
      {/* The dialog mounts its content only while shown, so each opening starts afresh. */}
      <RequestExamForm titleId={titleId} onClose={onClose} {...formProps} />
    </Dialog>
  );
}

type RequestExamFormProps = Omit<RequestExamDialogProps, 'open'> & { titleId: string };

function RequestExamForm({
  titleId,
  onClose,
  initialCategory,
  initialCountry,
  initialName,
  onSent,
}: RequestExamFormProps) {
  const t = useTranslations('ExamDirectory.requestDialog');
  const categories = useTranslations('ExamDirectory.categories');
  const locale = useLocale();
  const isWide = useMediaQuery(TABLET_UP);
  const detailsId = useId();

  const [category, setCategory] = useState<ExamCategory>(initialCategory);
  const [country, setCountry] = useState(initialCountry);
  const [name, setName] = useState(initialName.trim().slice(0, NAME_MAX));
  const [details, setDetails] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  const showNameError = (message: string) => {
    setNameError(message);
    nameRef.current?.focus();
  };

  const categoryOptions = EXAM_CATEGORIES.map((value) => ({ value, label: categories(value) }));
  const countryCodes = DEFAULT_COUNTRIES.includes(country as (typeof DEFAULT_COUNTRIES)[number])
    ? DEFAULT_COUNTRIES
    : [country, ...DEFAULT_COUNTRIES];
  const countryOptions = countryCodes.map((code) => ({
    value: code,
    label: countryName(code, locale),
  }));

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const examName = name.trim();
    if (!examName) return showNameError(t('nameRequired'));
    if (examName.length < NAME_MIN) return showNameError(t('nameTooShort'));
    onSent({ category, country, name: examName, details: isWide ? details.trim() : '' });
    return undefined;
  };

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4 md:gap-5">
      <div className="flex flex-col gap-2">
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {t('title')}
        </h2>
        <p className="text-body-md text-fg-secondary">{isWide ? t('body') : t('bodyShort')}</p>
      </div>

      <SelectField
        label={t('category')}
        placeholder={t('category')}
        sheetTitle={t('categorySheet')}
        closeLabel={t('close')}
        options={categoryOptions}
        value={category}
        onChange={(value) => setCategory(value as ExamCategory)}
      />
      <SelectField
        label={t('country')}
        placeholder={t('country')}
        sheetTitle={t('countrySheet')}
        closeLabel={t('close')}
        options={countryOptions}
        value={country}
        onChange={setCountry}
      />
      <TextField
        label={t('name')}
        placeholder={t('namePlaceholder')}
        ref={nameRef}
        value={name}
        maxLength={NAME_MAX}
        autoComplete="off"
        data-autofocus
        onChange={(event) => {
          setName(event.target.value);
          if (nameError) setNameError(null);
        }}
        error={nameError}
      />

      {isWide ? (
        <>
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={detailsId} className="text-body-md font-medium text-fg">
                {t('details')}
              </label>
              <span className="text-caption text-fg-tertiary">{t('optional')}</span>
            </div>
            <textarea
              id={detailsId}
              value={details}
              maxLength={DETAILS_MAX}
              onChange={(event) => setDetails(event.target.value)}
              placeholder={t('detailsPlaceholder')}
              className={cn(
                'h-[88px] w-full resize-none rounded-md border border-line bg-subtle px-4 py-3 text-body-md text-fg outline-none placeholder:text-fg-tertiary',
                'transition-[border-color,box-shadow,background-color] duration-150 ease-out',
                'focus:border-focus focus:bg-surface focus:shadow-focus',
              )}
            />
          </div>
          <p className="text-caption text-fg-tertiary">{t('footnote')}</p>
        </>
      ) : null}

      <DialogActions>
        <Button variant="secondary" onClick={onClose} className="h-12 md:h-11">
          {t('cancel')}
        </Button>
        <Button type="submit" className="h-12 md:h-11">
          {t('send')}
        </Button>
      </DialogActions>
    </form>
  );
}
