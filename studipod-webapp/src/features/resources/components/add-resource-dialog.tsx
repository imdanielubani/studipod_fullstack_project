'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { FieldMessage } from '@/components/ui/field-message';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import type { Resource, ResourceOptions } from '../api';
import { useAddResource } from '../hooks/use-resources';
import {
  checkFile,
  fieldsOf,
  fileTypeOf,
  formatSize,
  resourceProblemOf,
  RESOURCE_ACCEPT,
  titleFromFileName,
  type FileProblem,
  type FormField,
} from '../lib/resource-files';
import { FileTypeTile, SelectBox, useResourceToasts } from './resource-bits';
import { isTitleValid, TitleAndDescription } from './resource-fields';

type Scope = 'exam' | 'category';

const FILE_MESSAGES: Record<FileProblem | 'missing', string> = {
  missing: 'fileRequired',
  type: 'fileType',
  size: 'fileSize',
  empty: 'fileEmpty',
};

const KIND_OF_TYPE = {
  pdf: 'pdf',
  doc: 'word',
  docx: 'word',
  ppt: 'powerpoint',
  pptx: 'powerpoint',
} as const;

/**
 * Add resource: choose a PDF, Word or PowerPoint file (50 MB at most), give it a title, say
 * whether it's for one exam (with an optional subject) or a whole category, then it uploads
 * with a progress bar and everyone can see it at once.
 */
export function AddResourceDialog({
  open,
  options,
  onClose,
  onAdded,
}: {
  open: boolean;
  options: ResourceOptions | undefined;
  onClose: () => void;
  onAdded: (resource: Resource) => void;
}) {
  const titleId = useId();
  const bodyId = useId();
  const add = useAddResource();
  // A new form each time it opens.
  const [round, setRound] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setRound((value) => value + 1);
  }
  return (
    <Dialog
      open={open}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={add.isPending ? undefined : onClose}
      className="md:max-h-[calc(100dvh-48px)] md:w-[560px] md:overflow-y-auto"
    >
      <AddForm
        key={round}
        titleId={titleId}
        bodyId={bodyId}
        options={options}
        add={add}
        onClose={onClose}
        onAdded={onAdded}
      />
    </Dialog>
  );
}

function AddForm({
  titleId,
  bodyId,
  options,
  add,
  onClose,
  onAdded,
}: {
  titleId: string;
  bodyId: string;
  options: ResourceOptions | undefined;
  add: ReturnType<typeof useAddResource>;
  onClose: () => void;
  onAdded: (resource: Resource) => void;
}) {
  const t = useTranslations('Resources');
  const toasts = useResourceToasts();
  const inputId = useId();
  const fileErrorId = useId();
  const scopeErrorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const firstExam = options?.myExamIds.find((id) => options.exams.some((exam) => exam.id === id));
  const [file, setFile] = useState<File | null>(null);
  const [fileProblem, setFileProblem] = useState<FileProblem | 'missing' | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [scope, setScope] = useState<Scope>('exam');
  const [examId, setExamId] = useState(firstExam ?? '');
  const [categoryId, setCategoryId] = useState('');
  const [topic, setTopic] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [serverFields, setServerFields] = useState<FormField[]>([]);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const exam = options?.exams.find((item) => item.id === examId);
  const scopeMissing = scope === 'exam' ? !examId : !categoryId;
  const titleError =
    (showErrors && !isTitleValid(title)) || serverFields.includes('title')
      ? t('add.titleRequired')
      : null;
  const scopeError =
    (showErrors && scopeMissing) || serverFields.includes('scope') ? t('add.scopeRequired') : null;
  const fileMessage = fileProblem
    ? t(`add.${FILE_MESSAGES[fileProblem]}` as 'add.fileRequired')
    : null;
  const isBusy = add.isPending;

  const choose = (next: File | undefined) => {
    if (!next) return;
    const found = checkFile(next);
    setFileProblem(found);
    setFile(found ? null : next);
    setProblem(null);
    if (!found && !title.trim()) setTitle(titleFromFileName(next.name));
  };

  const submit = () => {
    setShowErrors(true);
    setServerFields([]);
    setProblem(null);
    if (!file) {
      setFileProblem((current) => current ?? 'missing');
      return;
    }
    if (!isTitleValid(title) || scopeMissing || isBusy) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setProgress(0);
    add.mutate(
      {
        file,
        details: {
          title: title.trim(),
          ...(description.trim() ? { description: description.trim() } : {}),
          ...(scope === 'exam' ? { examId, ...(topic ? { topic } : {}) } : { categoryId }),
        },
        onProgress: setProgress,
        signal: controller.signal,
      },
      {
        onSuccess: (resource) => {
          setProgress(null);
          toasts.success(
            'added',
            t('toasts.addedTitle'),
            t('toasts.addedBody', { title: resource.title }),
          );
          onAdded(resource);
        },
        onError: (error) => {
          setProgress(null);
          if (error instanceof DOMException && error.name === 'AbortError') return;
          const fields = fieldsOf(error);
          setServerFields(fields);
          const kind = resourceProblemOf(error);
          if (kind === 'fileUnsupported' || kind === 'fileTooLarge') {
            setFileProblem(kind === 'fileUnsupported' ? 'type' : 'size');
            setFile(null);
          }
          if (fields.length === 0) setProblem(t(`problems.${kind}`));
        },
      },
    );
  };

  const percent = progress === null ? 0 : Math.round(progress * 100);
  const isChecking = isBusy && progress !== null && progress >= 1;
  const fileType = file ? fileTypeOf(file.name) : null;

  return (
    <form
      noValidate
      className="flex flex-col gap-4 md:gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="flex flex-col gap-2">
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {t('add.title')}
        </h2>
        <p id={bodyId} className="text-body-md text-fg-secondary">
          {t('add.body')}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-body-md font-medium text-fg">{t('add.file')}</span>
        <div
          className={cn(
            'flex flex-col gap-3 rounded-xl border border-dashed p-4 md:flex-row md:items-center',
            fileMessage ? 'border-danger' : 'border-line-strong',
          )}
        >
          {file && fileType ? (
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <FileTypeTile kind={KIND_OF_TYPE[fileType]} />
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-body-sm font-medium text-fg">{file.name}</span>
                <span className="text-caption text-fg-tertiary">{formatSize(file.size)}</span>
              </div>
            </div>
          ) : (
            <p className="flex-1 text-body-sm text-fg-secondary">{t('add.fileHint')}</p>
          )}
          <label
            htmlFor={inputId}
            className={cn(
              'inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md border border-line-strong bg-action-secondary px-4 text-body-md font-medium text-fg md:h-10',
              'transition-[background-color,transform] duration-150 ease-out hover:bg-action-secondary-hover active:scale-[0.97]',
              'has-focus-visible:shadow-focus',
              isBusy && 'pointer-events-none opacity-50',
            )}
          >
            <ShellIcon name="paperclip" size={16} />
            {file ? t('add.changeFile') : t('add.chooseFile')}
            <input
              ref={inputRef}
              id={inputId}
              type="file"
              accept={RESOURCE_ACCEPT}
              disabled={isBusy}
              aria-describedby={fileMessage ? fileErrorId : undefined}
              aria-invalid={fileMessage ? true : undefined}
              onChange={(event) => {
                choose(event.target.files?.[0]);
                event.target.value = '';
              }}
              className="sr-only"
            />
          </label>
        </div>
        {fileMessage ? <FieldMessage id={fileErrorId}>{fileMessage}</FieldMessage> : null}
      </div>

      <TitleAndDescription
        title={title}
        description={description}
        titleError={titleError}
        descriptionError={serverFields.includes('description') ? t('problems.other') : null}
        onTitle={setTitle}
        onDescription={setDescription}
      />

      <fieldset
        className="flex flex-col gap-3"
        aria-describedby={scopeError ? scopeErrorId : undefined}
      >
        <legend className="mb-1 text-body-md font-medium text-fg">{t('add.forLabel')}</legend>
        <div className="grid grid-cols-2 gap-2">
          {(['exam', 'category'] as const).map((value) => (
            <label
              key={value}
              className={cn(
                'flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-body-sm text-fg md:min-h-10',
                'transition-[border-color,background-color] duration-150 ease-out has-focus-visible:shadow-focus',
                scope === value
                  ? 'border-focus bg-brand-soft'
                  : 'border-line hover:border-line-strong',
              )}
            >
              <input
                type="radio"
                name="resource-scope"
                value={value}
                checked={scope === value}
                disabled={isBusy}
                onChange={() => setScope(value)}
                className="size-4 shrink-0 cursor-pointer accent-action-primary"
              />
              {t(value === 'exam' ? 'add.scopeExam' : 'add.scopeCategory')}
            </label>
          ))}
        </div>
        {scope === 'exam' ? (
          <div className="grid gap-3 md:grid-cols-2">
            <SelectBox
              label={t('add.examLabel')}
              value={examId}
              isInvalid={Boolean(scopeError)}
              disabled={isBusy}
              onChange={(value) => {
                setExamId(value);
                setTopic('');
              }}
            >
              <option value="">{t('add.examPlaceholder')}</option>
              {(options?.exams ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </SelectBox>
            {exam && exam.topics.length > 0 ? (
              <SelectBox
                label={t('add.topicLabel')}
                value={topic}
                isInvalid={serverFields.includes('topic')}
                disabled={isBusy}
                onChange={setTopic}
              >
                <option value="">{t('add.topicPlaceholder')}</option>
                {exam.topics.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </SelectBox>
            ) : null}
          </div>
        ) : (
          <SelectBox
            label={t('add.categoryLabel')}
            value={categoryId}
            isInvalid={Boolean(scopeError)}
            disabled={isBusy}
            onChange={setCategoryId}
          >
            <option value="">{t('add.categoryPlaceholder')}</option>
            {(options?.categories ?? []).map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </SelectBox>
        )}
        {scopeError ? <FieldMessage id={scopeErrorId}>{scopeError}</FieldMessage> : null}
        {serverFields.includes('topic') ? (
          <FieldMessage>{t('add.topicInvalid')}</FieldMessage>
        ) : null}
      </fieldset>

      {progress !== null ? (
        <div className="flex flex-col gap-2">
          <div
            role="progressbar"
            aria-label={t('add.progressLabel')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="h-2 w-full overflow-hidden rounded-full bg-subtle"
          >
            <div
              className="h-full origin-left rounded-full bg-action-primary transition-transform duration-200 ease-out motion-reduce:transition-none"
              style={{ transform: `scaleX(${progress})` }}
            />
          </div>
          <p aria-live="polite" className="text-caption text-fg-secondary">
            {isChecking ? t('add.checking') : t('add.progress', { percent })}
          </p>
        </div>
      ) : null}
      {problem ? <FieldMessage>{problem}</FieldMessage> : null}

      <DialogActions>
        <Button
          type="button"
          variant="secondary"
          size="md"
          onClick={() => {
            abortRef.current?.abort();
            onClose();
          }}
          className="max-md:h-12"
        >
          {t('add.cancel')}
        </Button>
        <Button
          type="submit"
          size="md"
          isLoading={isBusy}
          loadingLabel={t('add.submitting')}
          className="max-md:h-12"
        >
          {t('add.submit')}
        </Button>
      </DialogActions>
    </form>
  );
}
