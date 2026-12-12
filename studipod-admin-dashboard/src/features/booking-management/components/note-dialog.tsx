'use client';

import type { LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { TextAreaField } from '@/features/examination-management/components/shared/controls';
import {
  DialogFrame,
  type DialogTone,
} from '@/features/examination-management/components/shared/dialogs';

export const NOTE_MAX_LENGTH = 500;

/**
 * An action that needs a reason: a required note for the audit log, then a confirm
 * button. The note is checked here first; the server checks it again.
 */
export function NoteDialog({
  icon,
  tone = 'brand',
  title,
  description,
  noteLabel = 'Note for the audit log',
  noteHelper = 'Required. Other administrators see it in the audit log and on the session.',
  confirmLabel,
  pendingLabel,
  isPending,
  onConfirm,
  onClose,
  children,
}: {
  icon: LucideIcon;
  tone?: DialogTone;
  title: string;
  description: ReactNode;
  noteLabel?: string;
  noteHelper?: string;
  confirmLabel: string;
  pendingLabel: string;
  isPending: boolean;
  onConfirm: (note: string) => void;
  onClose: () => void;
  /** Extra fields above the note (for example the number of days). */
  children?: ReactNode;
}) {
  const [note, setNote] = useState('');
  const [isShowingError, setIsShowingError] = useState(false);
  const trimmed = note.trim();
  const error = isShowingError && !trimmed ? 'Add a note before you continue.' : undefined;

  return (
    <DialogFrame
      open
      onClose={isPending ? undefined : onClose}
      icon={icon}
      tone={tone}
      title={title}
      description={description}
      onSubmit={() => {
        if (!trimmed) {
          setIsShowingError(true);
          return;
        }
        onConfirm(trimmed);
      }}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant={tone === 'danger' ? 'danger' : 'primary'}
            isLoading={isPending}
            loadingLabel={pendingLabel}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {children}
        <TextAreaField
          label={noteLabel}
          value={note}
          maxLength={NOTE_MAX_LENGTH}
          onChange={(event) => setNote(event.target.value)}
          error={error}
          helper={noteHelper}
          disabled={isPending}
        />
      </div>
    </DialogFrame>
  );
}
