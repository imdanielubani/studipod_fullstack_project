'use client';

import { useCallback, useEffect, useState } from 'react';

import { COMMON_ERROR_CODES, isApiError } from '@/lib/api/api-error';

import { loadSupportApi, SUPPORT_ERROR_CODES, type SupportTicketDetail } from '../../../api';
import { useSupportTicketsStore } from '../../../lib/support-tickets-store';

export type TicketLoad =
  | { status: 'loading' }
  | { status: 'ready'; ticket: SupportTicketDetail }
  | { status: 'not-found' }
  | { status: 'error' };

/** Why a reply wasn't sent. */
export type ReplyProblem = 'locked' | 'rate-limited' | 'send';
/** The reply went, but its screenshot didn't. */
export type ScreenshotProblem = 'size' | 'type' | 'late' | 'other';

export type ReplyResult =
  | { isSent: true; wasReopened: boolean; screenshotProblem: ScreenshotProblem | null }
  | { isSent: false; problem: ReplyProblem };

function screenshotProblemOf(error: unknown): ScreenshotProblem {
  if (!isApiError(error)) return 'other';
  if (error.code === SUPPORT_ERROR_CODES.screenshotTooLarge) return 'size';
  if (error.code === SUPPORT_ERROR_CODES.screenshotUnsupportedType) return 'type';
  if (error.code === SUPPORT_ERROR_CODES.screenshotNotAllowed) return 'late';
  return 'other';
}

function replyProblemOf(error: unknown): ReplyProblem {
  if (!isApiError(error)) return 'send';
  if (error.code === SUPPORT_ERROR_CODES.ticketLocked) return 'locked';
  if (error.code === COMMON_ERROR_CODES.rateLimited || error.status === 429) return 'rate-limited';
  return 'send';
}

/** The candidate's latest message: the reply just sent, which a screenshot is added to. */
function lastOwnMessageId(ticket: SupportTicketDetail): string | null {
  for (let index = ticket.thread.length - 1; index >= 0; index -= 1) {
    const message = ticket.thread[index];
    if (message?.from === 'candidate') return message.id;
  }
  return null;
}

/**
 * One ticket: loads it (the backend marks support's replies read, so My tickets and Help's
 * count refresh), and replies to it or closes it.
 */
export function useSupportTicket(ticketId: string) {
  const [load, setLoad] = useState<TicketLoad>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const applyDetail = useSupportTicketsStore((state) => state.applyDetail);
  const refresh = useSupportTicketsStore((state) => state.refresh);

  useEffect(() => {
    let isCurrent = true;
    loadSupportApi()
      .then((api) => api.getTicket(ticketId))
      .then(
        (ticket) => {
          if (!isCurrent) return;
          setLoad({ status: 'ready', ticket });
          applyDetail(ticket);
          void refresh();
        },
        (error: unknown) => {
          if (!isCurrent) return;
          const isMissing = isApiError(error) && error.status === 404;
          setLoad({ status: isMissing ? 'not-found' : 'error' });
        },
      );
    return () => {
      isCurrent = false;
    };
  }, [ticketId, attempt, applyDetail, refresh]);

  const show = useCallback(
    (ticket: SupportTicketDetail) => {
      setLoad({ status: 'ready', ticket });
      applyDetail(ticket);
    },
    [applyDetail],
  );

  const reply = useCallback(
    async (message: string, file: File | null): Promise<ReplyResult> => {
      const before = load.status === 'ready' ? load.ticket : null;
      const api = await loadSupportApi();
      let ticket: SupportTicketDetail;
      try {
        ticket = await api.reply(ticketId, message);
      } catch (error: unknown) {
        const problem = replyProblemOf(error);
        // Past the reopen window: the page shows "send a new ticket" instead of the box.
        if (problem === 'locked' && before) {
          show({ ...before, canReply: false, reopenUntil: null });
        }
        return { isSent: false, problem };
      }
      show(ticket);
      const wasReopened = before?.status === 'resolved' || before?.status === 'closed';
      const messageId = file ? lastOwnMessageId(ticket) : null;
      if (!file || !messageId) return { isSent: true, wasReopened, screenshotProblem: null };
      try {
        show(await api.attachReplyScreenshot(ticketId, messageId, file));
        return { isSent: true, wasReopened, screenshotProblem: null };
      } catch (error: unknown) {
        return { isSent: true, wasReopened, screenshotProblem: screenshotProblemOf(error) };
      }
    },
    [load, ticketId, show],
  );

  const close = useCallback(async (): Promise<boolean> => {
    try {
      const api = await loadSupportApi();
      show(await api.closeTicket(ticketId));
      return true;
    } catch {
      return false;
    }
  }, [ticketId, show]);

  const retry = useCallback(() => {
    setLoad({ status: 'loading' });
    setAttempt((count) => count + 1);
  }, []);

  return { load, reply, close, retry };
}
