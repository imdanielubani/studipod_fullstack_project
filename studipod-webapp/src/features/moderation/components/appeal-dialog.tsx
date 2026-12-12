'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DialogActions } from '@/components/ui/dialog';
import { IconBadge } from '@/components/ui/icon-badge';
import { Popup, PopupForm } from '@/features/settings/components/dialogs/popup';

import type { Notice } from '../api';
import { appealProblemOf, useAppeal, type AppealProblem } from '../hooks/use-moderation';
import { shortDay } from '../lib/notice-format';
import { AppealField, isAppealReady } from './appeal-field';

type AppealDialogProps = {
  notice: Notice | null;
  open: boolean;
  onClose: () => void;
};

/**
 * Appeal a decision: why it should be looked at again (10 to 1,000 characters), then a
 * sent state. A closed or already appealed decision says so in place of the form.
 */
export function AppealDialog({ notice, open, onClose }: AppealDialogProps) {
  const t = useTranslations('Moderation');
  const appeal = useAppeal();
  const [message, setMessage] = useState('');
  const [isTooShort, setIsTooShort] = useState(false);
  const [problem, setProblem] = useState<AppealProblem | null>(null);
  const [isSent, setIsSent] = useState(false);

  const reset = () => {
    setMessage('');
    setIsTooShort(false);
    setProblem(null);
    setIsSent(false);
    appeal.reset();
  };

  const close = () => {
    if (!appeal.isPending) onClose();
  };

  return (
    <Popup
      open={open}
      title={isSent ? t('Appeal.sentTitle') : t('Appeal.title')}
      description={
        isSent
          ? t('Appeal.sentBody')
          : notice
            ? t('Appeal.subtitle', {
                kind: t(`kinds.${notice.kind}`),
                date: shortDay(notice.createdAt),
                reason: t(`reasons.${notice.reasonCategory}`),
              })
            : undefined
      }
      onDismiss={appeal.isPending ? undefined : close}
      onClosed={reset}
      width="lg"
    >
      {isSent ? (
        <div className="flex animate-enter flex-col gap-5">
          <IconBadge icon="/icons/ui/check-32-success.svg" size="lg" tone="success" />
          <DialogActions>
            <Button size="md" onClick={close} data-autofocus className="max-md:h-11">
              {t('Appeal.done')}
            </Button>
          </DialogActions>
        </div>
      ) : (
        <PopupForm
          onSubmit={() => {
            if (!notice) return;
            if (!isAppealReady(message)) {
              setIsTooShort(true);
              return;
            }
            setProblem(null);
            appeal.mutate(
              { decisionId: notice.id, message },
              {
                onSuccess: () => setIsSent(true),
                onError: (error) => setProblem(appealProblemOf(error)),
              },
            );
          }}
          cancelLabel={t('Appeal.cancel')}
          submitLabel={t('Appeal.send')}
          submittingLabel={t('Appeal.sending')}
          isSubmitting={appeal.isPending}
          isSubmitDisabled={problem === 'closed' || problem === 'already'}
          onCancel={close}
        >
          {problem ? (
            <Alert
              tone={problem === 'other' ? 'danger' : 'warning'}
              title={t('Appeal.errorTitle')}
              isScrolledIntoView
            >
              {t(`Appeal.errors.${problem}`)}
            </Alert>
          ) : null}
          <AppealField
            value={message}
            onChange={(value) => {
              setMessage(value);
              if (isTooShort && isAppealReady(value)) setIsTooShort(false);
            }}
            isTooShort={isTooShort}
            disabled={appeal.isPending}
          />
        </PopupForm>
      )}
    </Popup>
  );
}
