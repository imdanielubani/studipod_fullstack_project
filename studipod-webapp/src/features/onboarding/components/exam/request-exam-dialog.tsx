'use client';

import { useMutation } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';

import { loadOnboardingApi, type CountryCode } from '../../api';
import { countryName } from './exam-format';

type RequestExamDialogProps = {
  open: boolean;
  onClose: () => void;
  /** Prefilled exam name: the search the candidate typed, or empty. */
  initialName: string;
  /** Countries chosen in Step 2; the first is preselected (the home country). */
  countries: readonly CountryCode[];
  defaultCountry: CountryCode;
  /** Called with the exam name once the request has been sent. */
  onSent?: (examName: string) => void;
};

/**
 * "Request an exam". Tablet and desktop: a 460px popup with Country (prefilled from Step 2),
 * Exam name (required) and "Anything else?". Phones: a reduced sheet with the Exam name only;
 * the country is still sent. Sending closes it and confirms with a toast.
 */
export function RequestExamDialog({
  open,
  onClose,
  initialName,
  countries,
  defaultCountry,
  onSent,
}: RequestExamDialogProps) {
  const titleId = useId();

  return (
    <Dialog
      open={open}
      labelledBy={titleId}
      onDismiss={onClose}
      className="md:w-[460px]"
      contentClassName="pb-[max(32px,env(safe-area-inset-bottom))] md:pb-6"
    >
      {/* The dialog mounts its content only while open, so each opening starts afresh. */}
      <RequestExamForm
        titleId={titleId}
        initialName={initialName}
        countries={countries}
        defaultCountry={defaultCountry}
        onClose={onClose}
        onSent={onSent}
      />
    </Dialog>
  );
}

type RequestExamFormProps = Omit<RequestExamDialogProps, 'open'> & { titleId: string };

function RequestExamForm({
  titleId,
  initialName,
  countries,
  defaultCountry,
  onClose,
  onSent,
}: RequestExamFormProps) {
  const t = useTranslations('Onboarding.Exam.Request');
  const common = useTranslations('Onboarding.Common');
  const locale = useLocale();
  const isWide = useMediaQuery(TABLET_UP);
  const detailsId = useId();

  const [country, setCountry] = useState<CountryCode>(defaultCountry);
  const [name, setName] = useState(initialName);
  const [details, setDetails] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);

  const request = useMutation({
    mutationFn: async (input: { country: CountryCode; name: string; details: string }) =>
      (await loadOnboardingApi()).requestExam(input),
    onSuccess: (_result, input) => {
      notify.success({
        id: 'exam-request',
        title: t('sentTitle'),
        description: t('sentBody', { examName: input.name }),
        dismissLabel: t('dismiss'),
      });
      onSent?.(input.name);
      onClose();
    },
  });

  const countryOptions = (countries.length > 0 ? countries : [defaultCountry]).map((code) => ({
    value: code,
    label: countryName(code, locale),
  }));

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Keep the step's own form from seeing this submit.
    event.stopPropagation();
    const examName = name.trim();
    if (!examName) {
      setNameError(t('nameRequired'));
      return;
    }
    request.mutate({ country, name: examName, details: isWide ? details.trim() : '' });
  };

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4 md:gap-5">
      <div className="flex flex-col gap-2">
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {t('title')}
        </h2>
        <p className="text-body-md text-fg-secondary">{isWide ? t('body') : t('bodyShort')}</p>
      </div>

      {request.isError ? (
        <Alert tone="danger" title={t('errorTitle')} className="animate-fade-in">
          {t('errorBody')}
        </Alert>
      ) : null}

      {isWide ? (
        <SelectField
          label={t('country')}
          placeholder={t('country')}
          sheetTitle={t('countrySheetTitle')}
          closeLabel={common('close')}
          options={countryOptions}
          value={country}
          onChange={setCountry}
        />
      ) : null}

      <TextField
        label={t('name')}
        placeholder={t('namePlaceholder')}
        value={name}
        data-autofocus
        autoComplete="off"
        onChange={(event) => {
          setName(event.target.value);
          if (nameError) setNameError(null);
        }}
        error={nameError}
      />

      {isWide ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={detailsId} className="text-body-md font-medium text-fg">
              {t('details')}
            </label>
            <span className="text-caption text-fg-tertiary">{common('optional')}</span>
          </div>
          <textarea
            id={detailsId}
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            placeholder={t('detailsPlaceholder')}
            className={cn(
              'h-[88px] w-full resize-none rounded-md border border-line bg-subtle px-4 py-3 text-body-md text-fg outline-none placeholder:text-fg-tertiary',
              'transition-[border-color,box-shadow,background-color] duration-150 ease-out',
              'focus:border-focus focus:bg-surface focus:shadow-focus',
            )}
          />
        </div>
      ) : null}

      {isWide ? <p className="text-caption text-fg-tertiary">{t('footnote')}</p> : null}

      <DialogActions>
        <Button variant="secondary" onClick={onClose} disabled={request.isPending}>
          {t('cancel')}
        </Button>
        <Button type="submit" isLoading={request.isPending} loadingLabel={t('sending')}>
          {t('send')}
        </Button>
      </DialogActions>
    </form>
  );
}
