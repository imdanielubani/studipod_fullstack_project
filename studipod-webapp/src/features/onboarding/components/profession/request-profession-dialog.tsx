'use client';

import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';

import { Alert } from '@/components/ui/alert';
import { BodyPortal } from '@/components/ui/body-portal';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';

import { loadOnboardingApi } from '../../api';

const NAME_MIN = 2;
const NAME_MAX = 120;

/**
 * "Can't find your profession? Request it": the same request the profession search offers
 * when nothing matches, reachable without searching first (and without a category), like
 * "Request it" on the exam step.
 */
export function RequestProfessionDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const titleId = useId();
  return (
    <BodyPortal>
      <Dialog open={open} labelledBy={titleId} onDismiss={onClose} className="md:w-[460px]">
        <RequestProfessionForm titleId={titleId} onClose={onClose} />
      </Dialog>
    </BodyPortal>
  );
}

function RequestProfessionForm({ titleId, onClose }: { titleId: string; onClose: () => void }) {
  const t = useTranslations('Onboarding.Profession');
  const common = useTranslations('Onboarding.Common');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const request = useMutation({
    mutationFn: async (professionName: string) =>
      (await loadOnboardingApi()).requestProfession({ name: professionName }),
    onSuccess: (_result, professionName) => {
      notify.success({
        id: 'profession-request',
        title: t('requestSentTitle'),
        description: t('requestSentBody', { name: professionName }),
        dismissLabel: t('dismiss'),
      });
      onClose();
    },
  });

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Keep the step's own form from seeing this submit.
    event.stopPropagation();
    if (request.isPending) return;
    const trimmed = name.trim();
    if (trimmed.length < NAME_MIN) {
      setError(t('requestNameRequired'));
      return;
    }
    setError(null);
    request.mutate(trimmed);
  };

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {t('requestTitle')}
        </h2>
        <p className="text-body-md text-fg-secondary">{t('requestBody')}</p>
      </div>
      {request.isError ? (
        <Alert tone="danger" title={t('requestErrorTitle')}>
          {t('requestError')}
        </Alert>
      ) : null}
      <TextField
        label={t('requestNameLabel')}
        placeholder={t('requestNamePlaceholder')}
        value={name}
        maxLength={NAME_MAX}
        onChange={(event) => setName(event.target.value)}
        error={error ?? undefined}
        disabled={request.isPending}
        data-autofocus
      />
      <DialogActions>
        <Button variant="secondary" onClick={onClose} disabled={request.isPending}>
          {common('cancel')}
        </Button>
        <Button type="submit" isLoading={request.isPending} loadingLabel={t('requesting')}>
          {t('requestSend')}
        </Button>
      </DialogActions>
    </form>
  );
}
