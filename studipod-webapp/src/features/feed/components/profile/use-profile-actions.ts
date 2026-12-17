'use client';

import { useTranslations } from 'next-intl';

import { notify } from '@/components/ui/toast';

import { useFeedStore } from '../../lib/feed-store';
import { profileHref } from '../../lib/feed-routes';
import type { FeedPerson } from '../../lib/types';

/** Toasts with Undo stay a little longer (design motion notes: 8s). */
const UNDO_DURATION_MS = 8_000;

/**
 * What you can do to someone from their profile, each with its toast (design "Request sent",
 * "Unfollowed", "Muted", "Profile link copied", "Unblocked"). Every change is kept in the
 * Feed's in-memory store, so the feed and other profiles agree.
 */
export function useProfileActions(person: FeedPerson) {
  const t = useTranslations('Feed.ProfileToasts');
  const store = useFeedStore;
  const dismissLabel = t('dismiss');
  const name = person.name;
  const id = person.id;

  const requestPartner = () => {
    store.getState().requestPartner(id);
    notify.success({
      id: `profile-request-${id}`,
      title: t('requestSent', { name }),
      dismissLabel,
      durationMs: UNDO_DURATION_MS,
      action: { label: t('cancelRequest'), onClick: () => store.getState().cancelRequest(id) },
    });
  };

  const cancelRequest = () => {
    store.getState().cancelRequest(id);
    notify.info({
      id: `profile-request-${id}`,
      title: t('requestCancelled', { name }),
      dismissLabel,
    });
  };

  const unfollow = () => {
    store.getState().unfollow(id);
    notify.success({
      id: `profile-follow-${id}`,
      title: t('unfollowed', { name }),
      dismissLabel,
      durationMs: UNDO_DURATION_MS,
      action: { label: t('undo'), onClick: () => store.getState().refollow(id) },
    });
  };

  const refollow = () => {
    store.getState().refollow(id);
    notify.success({ id: `profile-follow-${id}`, title: t('followed', { name }), dismissLabel });
  };

  const toggleMute = () => {
    const isMuted = !!store.getState().muted[id];
    if (isMuted) {
      store.getState().unmute(id);
      notify.success({ id: `profile-mute-${id}`, title: t('unmuted', { name }), dismissLabel });
      return;
    }
    store.getState().mute(id);
    notify.success({
      id: `profile-mute-${id}`,
      title: t('muted', { name }),
      dismissLabel,
      durationMs: UNDO_DURATION_MS,
      action: { label: t('undo'), onClick: () => store.getState().unmute(id) },
    });
  };

  const unblock = () => {
    store.getState().unblock(id);
    notify.success({
      id: `profile-block-${id}`,
      title: t('unblocked', { name }),
      dismissLabel,
      durationMs: UNDO_DURATION_MS,
      action: { label: t('undo'), onClick: () => store.getState().block(id) },
    });
  };

  const copyLink = () => copyProfileLink(profileHref(id), t);

  return { requestPartner, cancelRequest, unfollow, refollow, toggleMute, unblock, copyLink };
}

type ToastCopy = ReturnType<typeof useTranslations<'Feed.ProfileToasts'>>;

/** Copies the full link to a profile and says so; says how to copy it by hand if it can't. */
export function copyProfileLink(path: string, t: ToastCopy): void {
  const dismissLabel = t('dismiss');
  const failed = () =>
    notify.error({
      id: 'profile-link',
      title: t('linkFailed'),
      description: t('linkFailedBody'),
      dismissLabel,
    });
  const copy = navigator.clipboard?.writeText(`${window.location.origin}${path}`);
  if (!copy) {
    failed();
    return;
  }
  copy.then(
    () => notify.success({ id: 'profile-link', title: t('linkCopied'), dismissLabel }),
    failed,
  );
}

/** How you follow someone: a partner you follow, someone to follow, or a request waiting. */
export type FollowState = 'following' | 'follow' | 'requested';

export function followStateOf(
  person: FeedPerson,
  requested: Readonly<Record<string, true>>,
  unfollowed: Readonly<Record<string, true>>,
): FollowState {
  if (person.relationship === 'partner') return unfollowed[person.id] ? 'follow' : 'following';
  return requested[person.id] ? 'requested' : 'follow';
}

/** The follow state from the store, and what pressing the button does in that state. */
export function useFollowState(person: FeedPerson): {
  state: FollowState;
  press: () => void;
} {
  const requested = useFeedStore((store) => store.requested);
  const unfollowed = useFeedStore((store) => store.unfollowed);
  const actions = useProfileActions(person);
  const state = followStateOf(person, requested, unfollowed);
  const isPartner = person.relationship === 'partner';
  const press = () => {
    if (state === 'requested') actions.cancelRequest();
    else if (state === 'following') actions.unfollow();
    else if (isPartner) actions.refollow();
    else actions.requestPartner();
  };
  return { state, press };
}
