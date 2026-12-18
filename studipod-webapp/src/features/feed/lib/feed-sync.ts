import { notify } from '@/components/ui/toast';
import { loadPartnersApi } from '@/features/matching/api';
import type { ReportReason as PersonReportReason } from '@/features/matching/api';
import { isApiError } from '@/lib/api/api-error';

import { apiId } from '../api/adapt';
import { getFeedApi, isFeedLive, type FeedApi, type FeedReportReason } from '../api';

/**
 * Sends what the candidate did in the Feed to studipod-backend. The stores change at once
 * (the screen never waits); if the server refuses, `undo` puts the screen back and a toast
 * says so. Does nothing while the Feed runs on the sample.
 */

const FAILED = "That didn't save. Check your connection and try again.";

function failed(error: unknown): void {
  const message =
    isApiError(error) && error.status > 0 && error.status < 500 ? error.message : FAILED;
  notify.error({
    id: 'feed-sync-failed',
    title: message,
    phoneText: message,
    dismissLabel: 'Dismiss',
  });
}

export function syncFeed(send: (api: FeedApi) => Promise<unknown>, undo?: () => void): void {
  if (!isFeedLive()) return;
  send(getFeedApi()).catch((error: unknown) => {
    undo?.();
    failed(error);
  });
}

/** Comment likes are kept under `post#comment` (posts) or `reel/comment/comment` (reels). */
export function commentIdOfLikeKey(key: string): string | null {
  const hash = key.indexOf('#');
  if (hash !== -1) return key.slice(hash + 1);
  const marker = '/comment/';
  const at = key.indexOf(marker);
  return at === -1 ? null : key.slice(at + marker.length);
}

export function syncLike(key: string, isLiked: boolean, undo: () => void): void {
  const commentId = commentIdOfLikeKey(key);
  syncFeed(
    (api) => (commentId ? api.likeComment(commentId, isLiked) : api.like(key, isLiked)),
    undo,
  );
}

const blockListeners = new Set<() => void>();

/**
 * Called each time a block or unblock made in the Feed reaches the server, so lists kept
 * elsewhere (Settings › Blocked) refresh. Returns the way to stop listening.
 */
export function onFeedBlockSynced(listener: () => void): () => void {
  blockListeners.add(listener);
  return () => {
    blockListeners.delete(listener);
  };
}

/** Partner requests, blocks and person reports live in Find partners (/v1/partners). */
function syncPartners(
  send: (api: Awaited<ReturnType<typeof loadPartnersApi>>) => Promise<unknown>,
  undo?: () => void,
  done?: () => void,
): void {
  if (!isFeedLive()) return;
  loadPartnersApi()
    .then(send)
    .then(() => done?.())
    .catch((error: unknown) => {
      undo?.();
      failed(error);
    });
}

/** "Follow": a study partner request on the exam you share with them. */
export function syncPartnerRequest(personId: string, undo: () => void): void {
  syncPartners(async (api) => {
    const id = apiId(personId);
    const profile = await api.profile(id);
    await api.sendRequest({ recipientId: id, examId: profile.examId });
  }, undo);
}

export function syncCancelRequest(personId: string, undo: () => void): void {
  syncPartners(async (api) => {
    const id = apiId(personId);
    const { sent } = await api.listRequests();
    const request = sent.find((entry) => entry.candidate.id === id);
    if (request) await api.withdrawRequest(request.id);
  }, undo);
}

export function syncBlock(personId: string, isBlocked: boolean, undo: () => void): void {
  syncPartners(
    (api) => (isBlocked ? api.block(apiId(personId), 'profile') : api.unblock(apiId(personId))),
    undo,
    () => blockListeners.forEach((listener) => listener()),
  );
}

/** Feed report reasons as Find partners knows them, for reports about a person. */
const PERSON_REASONS: Readonly<Record<FeedReportReason, PersonReportReason>> = {
  patient: 'offensive',
  liveExam: 'other',
  harassment: 'harassment',
  spam: 'spam',
  falseInfo: 'other',
  other: 'other',
};

export function syncPersonReport(
  personId: string,
  reason: FeedReportReason,
  details: string | undefined,
  alsoBlock: boolean,
): void {
  syncPartners((api) =>
    api.report({
      userId: apiId(personId),
      reason: PERSON_REASONS[reason],
      ...(details ? { details } : {}),
      alsoBlock,
    }),
  );
}
