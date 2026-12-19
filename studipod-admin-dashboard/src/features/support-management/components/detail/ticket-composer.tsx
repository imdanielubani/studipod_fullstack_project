'use client';

import { CheckCircle2, Lock, Send } from 'lucide-react';
import { useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import {
  SegmentedTabs,
  TextAreaField,
} from '@/features/examination-management/components/shared/controls';
import { cn } from '@/lib/utils';
import { isApiError } from '@/services/http/api-error';

import { SUPPORT_ERROR_CODES, SUPPORT_LIMITS, type TicketDetail } from '../../api/contract';
import { useTicketAction } from '../../api/queries';
import { SettingsCard } from '../support-ui';

type Mode = 'reply' | 'note';
type Sending = 'reply' | 'resolve' | 'note' | null;

/**
 * Write to the candidate (Send reply, or Reply and resolve) or leave an internal note for
 * the team. Needs tickets.reply; the page doesn't show it without.
 */
export function TicketComposer({ ticket, index }: { ticket: TicketDetail; index: number }) {
  const action = useTicketAction();
  const [mode, setMode] = useState<Mode>('reply');
  const [text, setText] = useState('');
  const [sending, setSending] = useState<Sending>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const isNote = mode === 'note';
  const firstName = ticket.candidate.name.split(' ')[0] ?? ticket.candidate.name;

  const send = (kind: Exclude<Sending, null>) => {
    const body = text.trim();
    setProblem(null);
    if (!body) {
      setProblem(isNote ? 'Write the note first.' : 'Write your reply first.');
      return;
    }
    setSending(kind);
    action.mutate(
      kind === 'note'
        ? { kind: 'note', ticketId: ticket.id, note: body }
        : { kind: 'reply', ticketId: ticket.id, message: body, resolve: kind === 'resolve' },
      {
        onSuccess: () => {
          setText('');
          notify.success({
            id: `ticket-${kind}`,
            title:
              kind === 'note'
                ? 'Internal note added'
                : kind === 'resolve'
                  ? 'Reply sent and ticket resolved'
                  : 'Reply sent',
            description:
              kind === 'note'
                ? 'Only the team can see it.'
                : `${ticket.candidate.name} gets it by email and in the app.`,
          });
        },
        onError: (error) => {
          if (isApiError(error) && error.code === SUPPORT_ERROR_CODES.validation) {
            setProblem('Check the message: it can be up to 5,000 characters.');
            return;
          }
          notifyRequestFailure(error);
        },
        onSettled: () => setSending(null),
      },
    );
  };

  return (
    <SettingsCard
      index={index}
      title={isNote ? 'Internal note' : `Reply to ${firstName}`}
      subtitle={
        isNote
          ? 'Notes stay inside the team. The candidate never sees them.'
          : 'Your reply is sent by email and shows in their Help page.'
      }
      className={cn(
        'transition-[background-color,border-color] duration-200 ease-ui-out',
        isNote && 'border-warning-subtle bg-warning-bg',
      )}
    >
      <SegmentedTabs
        label="Write"
        value={mode}
        onChange={(next) => {
          setMode(next);
          setProblem(null);
        }}
        tabs={[
          { key: 'reply', label: 'Reply' },
          { key: 'note', label: 'Internal note' },
        ]}
      />
      <TextAreaField
        label={isNote ? 'Note for the team' : 'Your reply'}
        value={text}
        maxLength={SUPPORT_LIMITS.message}
        onChange={(event) => setText(event.target.value)}
        placeholder={isNote ? 'What should the team know?' : `Write to ${ticket.candidate.name}…`}
        helper={`${text.length.toLocaleString('en-GB')} of 5,000 characters`}
        disabled={action.isPending}
        className="[&_textarea]:h-32"
      />
      {problem ? <Alert tone="warning" title={problem} /> : null}
      <div className="flex flex-wrap justify-end gap-2 max-sm:[&>*]:flex-1">
        {isNote ? (
          <Button
            onClick={() => send('note')}
            isLoading={sending === 'note'}
            loadingLabel="Adding…"
            disabled={action.isPending}
          >
            <Lock aria-hidden className="size-4" />
            Add internal note
          </Button>
        ) : (
          <>
            <Button
              variant="secondary"
              onClick={() => send('resolve')}
              isLoading={sending === 'resolve'}
              loadingLabel="Sending…"
              disabled={action.isPending}
            >
              <CheckCircle2 aria-hidden className="size-4" />
              Reply and resolve
            </Button>
            <Button
              onClick={() => send('reply')}
              isLoading={sending === 'reply'}
              loadingLabel="Sending…"
              disabled={action.isPending}
            >
              <Send aria-hidden className="size-4" />
              Send reply
            </Button>
          </>
        )}
      </div>
    </SettingsCard>
  );
}
