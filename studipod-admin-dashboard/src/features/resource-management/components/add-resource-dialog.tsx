'use client';

import { FilePlus2, Plus } from 'lucide-react';
import { useId, useState, type ChangeEvent } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import {
  useCountries,
  useCreateExam,
  useCreateGroup,
} from '@/features/examination-management/api/queries';
import {
  SelectField,
  TextAreaField,
} from '@/features/examination-management/components/shared/controls';
import { DialogFrame } from '@/features/examination-management/components/shared/dialogs';
import { cn } from '@/lib/utils';
import { isApiError } from '@/services/http/api-error';

import {
  RESOURCE_ACCEPT,
  RESOURCE_ERROR_CODES as CODES,
  RESOURCE_LIMITS as LIMITS,
  type ResourceDetail,
  type ResourceOptions,
} from '../api/contract';
import { useAddResource, useRefreshResourceOptions } from '../api/queries';
import { fileTypeOf, formatSize } from '../lib/format';
import { useResourcePermissions } from '../lib/permissions';

type Scope = 'exam' | 'category';
const MB = 1024 * 1024;

/** Why a chosen file can't be used, or null when it can. */
export function fileProblem(file: File | null): string | null {
  if (!file) return 'Choose a file to upload.';
  if (!fileTypeOf(file.name))
    return 'Choose a PDF, Word (.doc, .docx) or PowerPoint (.ppt, .pptx) file.';
  if (file.size > LIMITS.maxBytes)
    return `That file is too large. Choose one of ${LIMITS.maxBytes / MB} MB or less.`;
  if (file.size === 0) return 'That file is empty. Choose another one.';
  return null;
}

/** What the API's answer means for the person adding the resource. */
function problemOf(error: unknown): string | null {
  if (!isApiError(error)) return null;
  switch (error.code) {
    case CODES.fileUnsupported:
      return 'This file isn’t a PDF, Word or PowerPoint file, or its contents don’t match its name. It was not added.';
    case CODES.fileTooLarge:
      return `That file is too large. Choose one of ${LIMITS.maxBytes / MB} MB or less.`;
    case CODES.uploadNotFound:
      return 'The upload expired or didn’t reach storage. Choose the file again.';
    case CODES.tooManyUploads:
      return 'Too many uploads are unfinished. Wait a few minutes and try again.';
    case CODES.filesUnavailable:
      return 'File storage isn’t available right now. Try again later.';
    case CODES.validation:
      return 'Check the title, description and what the resource is for.';
    case 'resources.upload_failed':
      return error.message;
    default:
      return null;
  }
}

/**
 * Adds a StudiPod team resource: the file (sent straight to private storage with a progress
 * bar), a title and description, and an exam (with an optional subject) or a whole category.
 * With exams.manage a missing exam or category can be added here too.
 */
export function AddResourceDialog({
  options,
  onClose,
  onAdded,
}: {
  options: ResourceOptions;
  onClose: () => void;
  onAdded: (resource: ResourceDetail) => void;
}) {
  const fileInputId = useId();
  const add = useAddResource();
  const { canManageCatalogue } = useResourcePermissions();
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [scope, setScope] = useState<Scope>('exam');
  const [examId, setExamId] = useState('');
  const [topic, setTopic] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [inline, setInline] = useState<Scope | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [hasTried, setHasTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const isPending = add.isPending;

  const exam = options.exams.find((item) => item.id === examId) ?? null;
  const trimmedTitle = title.trim();
  const errors = {
    file: hasTried ? fileProblem(file) : null,
    title:
      hasTried && (trimmedTitle.length < LIMITS.titleMin || trimmedTitle.length > LIMITS.titleMax)
        ? `Enter a title of ${LIMITS.titleMin} to ${LIMITS.titleMax} characters.`
        : null,
    exam: hasTried && scope === 'exam' && !examId ? 'Choose the exam it is for.' : null,
    category: hasTried && scope === 'category' && !categoryId ? 'Choose the category.' : null,
  };

  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0] ?? null;
    setFile(chosen);
    setProblem(null);
    if (chosen && !title)
      setTitle(
        chosen.name
          .replace(/\.[^.]+$/, '')
          .replace(/[_-]+/g, ' ')
          .trim(),
      );
  };

  const submit = () => {
    setHasTried(true);
    setProblem(null);
    if (Object.values({ ...errors, file: fileProblem(file) }).some(Boolean) || !file) return;
    if (trimmedTitle.length < LIMITS.titleMin || (scope === 'exam' ? !examId : !categoryId)) return;
    setProgress(0);
    add.mutate(
      {
        file,
        title: trimmedTitle,
        description: description.trim() || undefined,
        ...(scope === 'exam' ? { examId, ...(topic ? { topic } : {}) } : { categoryId }),
        onProgress: setProgress,
      },
      {
        onSuccess: (resource) => {
          notify.success({
            id: 'resource-added',
            title: `${resource.title} is in the Resource library`,
            description: 'Candidates with this exam are told in the app.',
          });
          onAdded(resource);
        },
        onError: (error) => {
          setProgress(null);
          const message = problemOf(error);
          if (message) return setProblem(message);
          notifyRequestFailure(error);
        },
      },
    );
  };

  return (
    <DialogFrame
      open
      size="wide"
      onClose={isPending ? undefined : onClose}
      icon={FilePlus2}
      tone="brand"
      title="Add a resource"
      description="Shown to candidates as from the StudiPod team. PDF, Word or PowerPoint, up to 50 MB."
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button type="submit" isLoading={isPending} loadingLabel="Adding…">
            Add resource
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <label htmlFor={fileInputId} className="text-body-md font-medium text-fg">
          File
        </label>
        <input
          id={fileInputId}
          type="file"
          accept={RESOURCE_ACCEPT}
          onChange={chooseFile}
          disabled={isPending}
          aria-invalid={errors.file ? true : undefined}
          className="text-body-sm text-fg-secondary file:mr-3 file:h-9 file:rounded-md file:border file:border-line-strong file:bg-surface file:px-3 file:text-body-sm file:font-medium file:text-fg"
        />
        {file ? (
          <p className="text-caption text-fg-secondary">
            {file.name} · {formatSize(file.size)}
          </p>
        ) : null}
        {errors.file ? <p className="text-caption text-danger">{errors.file}</p> : null}
        {progress !== null ? <UploadProgress fraction={progress} /> : null}
      </div>

      <TextField
        label="Title"
        value={title}
        maxLength={LIMITS.titleMax}
        onChange={(event) => setTitle(event.target.value)}
        error={errors.title}
        disabled={isPending}
      />
      <TextAreaField
        label="Description (optional)"
        value={description}
        maxLength={LIMITS.descriptionMax}
        onChange={(event) => setDescription(event.target.value)}
        disabled={isPending}
        className="[&_textarea]:h-24"
      />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-body-md font-medium text-fg">It is for</legend>
        <div className="flex flex-wrap gap-4 text-body-md text-fg">
          {(['exam', 'category'] as const).map((value) => (
            <label key={value} className="flex items-center gap-2">
              <input
                type="radio"
                name="resource-scope"
                value={value}
                checked={scope === value}
                onChange={() => setScope(value)}
                disabled={isPending}
              />
              {value === 'exam' ? 'One exam' : 'A whole exam category'}
            </label>
          ))}
        </div>
      </fieldset>

      {scope === 'exam' ? (
        <div className="flex flex-col gap-3">
          <SelectField
            label="Exam"
            options={options.exams.map((item) => ({ value: item.id, label: item.name }))}
            value={examId}
            onChange={(next) => {
              setExamId(next);
              setTopic('');
            }}
            placeholder="Choose an exam"
            error={errors.exam}
            disabled={isPending}
          />
          {exam && exam.topics.length > 0 ? (
            <SelectField
              label="Subject (optional)"
              options={[
                { value: '', label: 'Any subject' },
                ...exam.topics.map((item) => ({ value: item, label: item })),
              ]}
              value={topic}
              onChange={setTopic}
              disabled={isPending}
            />
          ) : null}
          <InlineToggle
            label="Add a new exam"
            isOpen={inline === 'exam'}
            canManage={canManageCatalogue}
            onToggle={() => setInline(inline === 'exam' ? null : 'exam')}
            disabled={isPending}
          />
          {inline === 'exam' && canManageCatalogue ? (
            <NewExamForm
              categories={options.categories}
              onCreated={(id) => {
                setExamId(id);
                setInline(null);
              }}
            />
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <SelectField
            label="Category"
            options={options.categories.map((item) => ({ value: item.id, label: item.name }))}
            value={categoryId}
            onChange={setCategoryId}
            placeholder="Choose a category"
            error={errors.category}
            disabled={isPending}
          />
          <InlineToggle
            label="Add a new category"
            isOpen={inline === 'category'}
            canManage={canManageCatalogue}
            onToggle={() => setInline(inline === 'category' ? null : 'category')}
            disabled={isPending}
          />
          {inline === 'category' && canManageCatalogue ? (
            <NewCategoryForm
              onCreated={(id) => {
                setCategoryId(id);
                setInline(null);
              }}
            />
          ) : null}
        </div>
      )}

      {problem ? <Alert tone="warning" title={problem} /> : null}
    </DialogFrame>
  );
}

function UploadProgress({ fraction }: { fraction: number }) {
  const percent = Math.round(Math.min(Math.max(fraction, 0), 1) * 100);
  return (
    <div className="flex items-center gap-3">
      <div
        role="progressbar"
        aria-label="Upload progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-2 flex-1 overflow-hidden rounded-full bg-subtle"
      >
        <div
          className="h-full origin-left rounded-full bg-brand transition-transform duration-200 ease-out motion-reduce:transition-none"
          style={{ transform: `scaleX(${percent / 100})` }}
        />
      </div>
      <span className="text-caption text-fg-secondary tabular-nums">{percent}%</span>
    </div>
  );
}

function InlineToggle({
  label,
  isOpen,
  canManage,
  onToggle,
  disabled,
}: {
  label: string;
  isOpen: boolean;
  canManage: boolean;
  onToggle: () => void;
  disabled: boolean;
}) {
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={onToggle}
        disabled={!canManage || disabled}
        aria-expanded={canManage ? isOpen : undefined}
        className={cn(
          'inline-flex w-fit items-center gap-1.5 rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none',
          'disabled:cursor-not-allowed disabled:text-fg-disabled disabled:no-underline',
        )}
      >
        <Plus aria-hidden className="size-4" />
        {label}
      </button>
      {!canManage ? (
        <p className="text-caption text-fg-tertiary">
          Adding exams and categories needs the exams.manage permission.
        </p>
      ) : null}
    </div>
  );
}

const INLINE_BOX = 'flex flex-col gap-3 rounded-lg border border-line bg-canvas p-4';

function NewExamForm({
  categories,
  onCreated,
}: {
  categories: ResourceOptions['categories'];
  onCreated: (id: string) => void;
}) {
  const createExam = useCreateExam();
  const refresh = useRefreshResourceOptions();
  const countries = useCountries();
  const [name, setName] = useState('');
  const [countryCode, setCountryCode] = useState('');
  const [groupId, setGroupId] = useState('');
  const [hasTried, setHasTried] = useState(false);

  const save = () => {
    setHasTried(true);
    if (!name.trim() || !countryCode) return;
    createExam.mutate(
      { name: name.trim(), countryCode, groupId: groupId || null, live: true },
      {
        onSuccess: async (exam) => {
          await refresh();
          notify.success({
            id: 'resource-exam-added',
            title: `${exam.name} was added`,
            description: 'It is in the exam catalogue now.',
          });
          onCreated(exam.id);
        },
        onError: notifyRequestFailure,
      },
    );
  };

  return (
    <div className={INLINE_BOX}>
      <TextField
        label="Exam name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={hasTried && !name.trim() ? 'Enter the exam’s name.' : null}
        disabled={createExam.isPending}
      />
      <SelectField
        label="Country"
        options={(countries.data ?? []).map((country) => ({
          value: country.code,
          label: country.name,
        }))}
        value={countryCode}
        onChange={setCountryCode}
        placeholder={countries.isPending ? 'Loading countries…' : 'Choose a country'}
        error={hasTried && !countryCode ? 'Choose the country.' : null}
        disabled={createExam.isPending}
      />
      <SelectField
        label="Category (optional)"
        options={[
          { value: '', label: 'No category' },
          ...categories.map((item) => ({ value: item.id, label: item.name })),
        ]}
        value={groupId}
        onChange={setGroupId}
        disabled={createExam.isPending}
      />
      <Button
        variant="secondary"
        onClick={save}
        isLoading={createExam.isPending}
        loadingLabel="Adding exam…"
        className="w-fit"
      >
        Save exam
      </Button>
    </div>
  );
}

function NewCategoryForm({ onCreated }: { onCreated: (id: string) => void }) {
  const createGroup = useCreateGroup();
  const refresh = useRefreshResourceOptions();
  const [name, setName] = useState('');
  const [hasTried, setHasTried] = useState(false);

  const save = () => {
    setHasTried(true);
    if (!name.trim()) return;
    createGroup.mutate(name.trim(), {
      onSuccess: async (group) => {
        await refresh();
        notify.success({
          id: 'resource-category-added',
          title: `${group.name} was added`,
          description: 'It is an exam category now.',
        });
        onCreated(group.id);
      },
      onError: notifyRequestFailure,
    });
  };

  return (
    <div className={INLINE_BOX}>
      <TextField
        label="Category name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={hasTried && !name.trim() ? 'Enter the category’s name.' : null}
        disabled={createGroup.isPending}
      />
      <Button
        variant="secondary"
        onClick={save}
        isLoading={createGroup.isPending}
        loadingLabel="Adding category…"
        className="w-fit"
      >
        Save category
      </Button>
    </div>
  );
}
