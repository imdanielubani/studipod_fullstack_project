'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { FieldMessage } from '@/components/ui/field-message';

import type { Resource } from '../api';
import { useUpdateResource } from '../hooks/use-resources';
import { fieldsOf, resourceProblemOf } from '../lib/resource-files';
import { useResourceToasts } from './resource-bits';
import { isTitleValid, TitleAndDescription } from './resource-fields';

/** Edit resource: the title and description of a resource the candidate added. */
export function EditResourceDialog({
  resource,
  onClose,
}: {
  resource: Resource | null;
  onClose: () => void;
}) {
  const titleId = useId();
  const bodyId = useId();
  const update = useUpdateResource();
  const [shown, setShown] = useState(resource);
  if (resource && resource !== shown) setShown(resource);
  return (
    <Dialog
      open={resource !== null}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={update.isPending ? undefined : onClose}
      className="md:max-h-[calc(100dvh-48px)] md:w-[540px] md:overflow-y-auto"
    >
      {shown ? (
        <EditForm
          key={shown.id}
          resource={shown}
          titleId={titleId}
          bodyId={bodyId}
          update={update}
          onClose={onClose}
        />
      ) : null}
    </Dialog>
  );
}

function EditForm({
  resource,
  titleId,
  bodyId,
  update,
  onClose,
}: {
  resource: Resource;
  titleId: string;
  bodyId: string;
  update: ReturnType<typeof useUpdateResource>;
  onClose: () => void;
}) {
  const t = useTranslations('Resources');
  const toasts = useResourceToasts();
  const [title, setTitle] = useState(resource.title);
  const [description, setDescription] = useState(resource.description);
  const [showErrors, setShowErrors] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const serverFields = fieldsOf(update.error);
  const titleError =
    (showErrors && !isTitleValid(title)) || serverFields.includes('title')
      ? t('add.titleRequired')
      : null;

  return (
    <form
      noValidate
      className="flex flex-col gap-4 md:gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        setShowErrors(true);
        if (!isTitleValid(title) || update.isPending) return;
        setProblem(null);
        update.mutate(
          { id: resource.id, change: { title: title.trim(), description: description.trim() } },
          {
            onSuccess: (saved) => {
              onClose();
              toasts.success(
                'saved',
                t('toasts.savedTitle'),
                t('toasts.savedBody', { title: saved.title }),
              );
            },
            onError: (error) => {
              if (fieldsOf(error).length === 0)
                setProblem(t(`problems.${resourceProblemOf(error)}`));
            },
          },
        );
      }}
    >
      <div className="flex flex-col gap-2">
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {t('edit.title')}
        </h2>
        <p id={bodyId} className="text-body-md text-fg-secondary">
          {t('edit.body')}
        </p>
      </div>
      <TitleAndDescription
        title={title}
        description={description}
        titleError={titleError}
        descriptionError={serverFields.includes('description') ? t('problems.other') : null}
        onTitle={setTitle}
        onDescription={setDescription}
      />
      {problem ? <FieldMessage>{problem}</FieldMessage> : null}
      <DialogActions>
        <Button
          type="button"
          variant="secondary"
          size="md"
          onClick={onClose}
          disabled={update.isPending}
          className="max-md:h-12"
        >
          {t('edit.cancel')}
        </Button>
        <Button
          type="submit"
          size="md"
          isLoading={update.isPending}
          loadingLabel={t('edit.saving')}
          className="max-md:h-12"
        >
          {t('edit.save')}
        </Button>
      </DialogActions>
    </form>
  );
}
