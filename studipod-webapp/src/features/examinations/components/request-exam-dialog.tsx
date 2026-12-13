'use client';

import { useTranslations } from 'next-intl';
import { useId, useRef, useState, type FormEvent } from 'react';

import { Alert } from '@/components/ui/alert';
import { BodyPortal } from '@/components/ui/body-portal';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';
import { focusWithoutKeyboard } from '@/lib/utilities/focus';

import type { ExamCategory } from '../api/contract';

/** Shortest and longest exam name accepted; anything else is a typo or a paste. */
const NAME_MIN = 2;
const NAME_MAX = 120;
const DETAILS_MAX = 500;

/** Wording a place can set for itself (onboarding's own design); the rest is shared. */
export type RequestExamCopy = {
  body: string;
  footnote: string;
  sentTitle: string;
  sentBody: (examName: string) => string;
};

export type ExamRequest = {
  /** A category id. Absent where the field is already known (onboarding: the profession). */
  category?: string;
  country: string;
  name: string;
  details: string;
};

type RequestExamDialogProps = {
  open: boolean;
  onClose: () => void;
  /** Shows the Category field with these choices. Leave out where the field is known. */
  categories?: readonly ExamCategory[];
  /** The category it starts on (an id from `categories`); none chosen when left out. */
  initialCategory?: string;
  /** Sent with the request without being asked: the filter's country or the home country. */
  country: string;
  /** Prefilled exam name: usually the search the candidate typed. */
  initialName: string;
  /**
   * Sends the request. While it runs the popup shows "Sending…"; if it fails the popup stays
   * open with an error. Leave out where nothing is sent yet.
   */
  onSend?: (request: ExamRequest) => Promise<void>;
  /** After sending: the popup has closed itself and shown "Request sent". */
  onSent?: (request: ExamRequest) => void;
  /** Overrides the description, footnote and toast; the Exam directory's by default. */
  copy?: RequestExamCopy;
};

/**
 * Request an exam, the same popup everywhere it's offered (Exam directory, My exams,
 * onboarding). Category → Exam name, plus "Anything else?" on tablet and desktop;
 * phones get a centred card with Send on top. Sending closes it and confirms with a toast.
 */
export function RequestExamDialog({ open, onClose, ...formProps }: RequestExamDialogProps) {
  const titleId = useId();
  return (
    <BodyPortal>
      <Dialog open={open} labelledBy={titleId} onDismiss={onClose} className="md:w-[460px]">
        {/* The dialog mounts its content only while shown, so each opening starts afresh. */}
        <RequestExamForm titleId={titleId} onClose={onClose} {...formProps} />
      </Dialog>
    </BodyPortal>
  );
}

type RequestExamFormProps = Omit<RequestExamDialogProps, 'open'> & { titleId: string };

function RequestExamForm({
  titleId,
  onClose,
  categories,
  initialCategory,
  country,
  initialName,
  onSend,
  onSent,
  copy,
}: RequestExamFormProps) {
  const t = useTranslations('ExamDirectory.requestDialog');
  const toast = useTranslations('ExamDirectory.toast');
  const isWide = useMediaQuery(TABLET_UP);
  const detailsId = useId();

  const [category, setCategory] = useState(
    categories?.some((option) => option.id === initialCategory) ? (initialCategory ?? '') : '',
  );
  const [name, setName] = useState(initialName.trim().slice(0, NAME_MAX));
  const [details, setDetails] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [hasSendError, setHasSendError] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  const showNameError = (message: string) => {
    setNameError(message);
    focusWithoutKeyboard(nameRef.current);
  };

  const categoryOptions = (categories ?? []).map(({ id, label }) => ({ value: id, label }));
  const finish = (request: ExamRequest) => {
    notify.success({
      id: 'exam-request',
      title: copy?.sentTitle ?? toast('requestTitle'),
      description: copy?.sentBody(request.name) ?? toast('requestBody', { exam: request.name }),
      dismissLabel: toast('dismiss'),
    });
    onSent?.(request);
    onClose();
  };

  const send = async (request: ExamRequest) => {
    if (!onSend) return finish(request);
    setIsSending(true);
    setHasSendError(false);
    try {
      await onSend(request);
    } catch {
      // The form stays filled in, so Send request can simply be tried again.
      setIsSending(false);
      setHasSendError(true);
      return undefined;
    }
    return finish(request);
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Keep a surrounding form (an onboarding step) from seeing this submit.
    event.stopPropagation();
    if (isSending) return;
    const examName = name.trim();
    if (!examName) return showNameError(t('nameRequired'));
    if (examName.length < NAME_MIN) return showNameError(t('nameTooShort'));
    void send({
      ...(category ? { category } : {}),
      country,
      name: examName,
      details: isWide ? details.trim() : '',
    });
    return undefined;
  };

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4 md:gap-5">
      <div className="flex flex-col gap-2">
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {t('title')}
        </h2>
        <p className="text-body-md text-fg-secondary">
          {isWide ? (copy?.body ?? t('body')) : t('bodyShort')}
        </p>
      </div>

      {hasSendError ? (
        <Alert tone="danger" title={t('errorTitle')} className="animate-fade-in">
          {t('errorBody')}
        </Alert>
      ) : null}

      {categoryOptions.length > 0 ? (
        <SelectField
          label={t('category')}
          placeholder={t('category')}
          sheetTitle={t('categorySheet')}
          closeLabel={t('close')}
          options={categoryOptions}
          value={category}
          onChange={setCategory}
        />
      ) : null}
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
          <p className="text-caption text-fg-tertiary">{copy?.footnote ?? t('footnote')}</p>
        </>
      ) : null}

      <DialogActions>
        <Button variant="secondary" onClick={onClose} disabled={isSending} className="h-12 md:h-11">
          {t('cancel')}
        </Button>
        <Button
          type="submit"
          isLoading={isSending}
          loadingLabel={t('sending')}
          className="h-12 md:h-11"
        >
          {t('send')}
        </Button>
      </DialogActions>
    </form>
  );
}
