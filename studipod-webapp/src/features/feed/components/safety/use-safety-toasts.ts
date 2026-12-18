'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { notify } from '@/components/ui/toast';

import { useFeedStore } from '../../lib/feed-store';
import type { FeedTarget } from '../../lib/feed-ui-store';
import { copyText, targetUrl } from '../post/post-lookup';

/** Toasts with Undo stay 8 seconds (design motion notes); the rest use the default 5. */
export const UNDO_TOAST_MS = 8000;

type Named = { id: string; name: string };

/**
 * Every toast from the post screens, share and safety popups (design 20B sections 7, 8 and
 * the reel and profile overlays). Other Feed screens can use these too, so the wording of
 * "muted", "blocked" and "link copied" is the same everywhere.
 */
export function useSafetyToasts() {
  const t = useTranslations('Feed.Toasts');
  const format = useFormatter();

  return useMemo(() => {
    const dismissLabel = t('dismiss');
    // Phones show one line in a dark bar above the navigation (design Feed toasts): the
    // title unless a call gives its own line.
    type Content = Parameters<typeof notify.success>[0];
    const success = (content: Content) =>
      notify.success({ ...content, phoneText: content.phoneText ?? content.title });
    const failure = (content: Content) =>
      notify.error({ ...content, phoneText: content.phoneText ?? content.title });
    const store = () => useFeedStore.getState();

    return {
      hidden(postId: string) {
        success({
          id: `hidden-${postId}`,
          title: t('hiddenTitle'),
          description: t('hiddenBody'),
          dismissLabel,
          durationMs: UNDO_TOAST_MS,
          action: { label: t('undo'), onClick: () => store().unhidePost(postId) },
        });
      },
      muted(person: Named) {
        success({
          id: `muted-${person.id}`,
          title: t('mutedTitle', { name: person.name }),
          description: t('mutedBody'),
          dismissLabel,
          durationMs: UNDO_TOAST_MS,
          action: { label: t('undo'), onClick: () => store().unmute(person.id) },
        });
      },
      unmuted(person: Named) {
        success({
          id: `muted-${person.id}`,
          title: t('unmutedTitle', { name: person.name }),
          description: t('unmutedBody'),
          dismissLabel,
        });
      },
      /** On a profile (design 10 · Profile): the white toast with the title only, on phones too. */
      blocked(person: Named, options: { isOnProfile?: boolean } = {}) {
        if (options.isOnProfile) {
          notify.success({
            id: `blocked-${person.id}`,
            title: t('blockedTitle', { name: person.name }),
            dismissLabel,
          });
          return;
        }
        success({
          id: `blocked-${person.id}`,
          title: t('blockedTitle', { name: person.name }),
          description: t('blockedBody'),
          dismissLabel,
        });
      },
      unblocked(person: Named) {
        success({
          id: `blocked-${person.id}`,
          title: t('unblockedTitle', { name: person.name }),
          description: t('unblockedBody'),
          dismissLabel,
          durationMs: UNDO_TOAST_MS,
          action: { label: t('undo'), onClick: () => store().block(person.id) },
        });
      },
      /** Copies the link to a post, reel or profile and says whether it worked. */
      async copyLink(target: FeedTarget) {
        const isCopied = await copyText(targetUrl(target));
        if (!isCopied) {
          failure({
            id: 'copy-link',
            title: t('copyFailedTitle'),
            description: t('copyFailedBody'),
            dismissLabel,
          });
          return;
        }
        success({
          id: 'copy-link',
          title: target.type === 'profile' ? t('profileLinkCopied') : t('linkCopiedTitle'),
          description: target.type === 'profile' ? undefined : t('linkCopiedBody'),
          dismissLabel,
        });
      },
      async copyComment(text: string) {
        const isCopied = await copyText(text);
        if (isCopied) {
          success({
            id: 'copy-text',
            title: t('textCopiedTitle'),
            description: t('textCopiedBody'),
            dismissLabel,
          });
        } else {
          failure({
            id: 'copy-text',
            title: t('textCopyFailedTitle'),
            description: t('textCopyFailedBody'),
            dismissLabel,
          });
        }
      },
      notInterested(kind: 'post' | 'reel') {
        success({
          id: 'not-interested',
          title: t('notInterestedTitle'),
          description: kind === 'reel' ? t('notInterestedReel') : t('notInterestedPost'),
          phoneText: kind === 'reel' ? t('notInterestedReel') : t('notInterestedPost'),
          dismissLabel,
        });
      },
      reported(target: FeedTarget, person: Named | undefined, isBlocked: boolean) {
        const name = person?.name ?? '';
        const blockedLine = isBlocked && person ? ` ${t('reportedAndBlocked', { name })}` : '';
        if (target.type === 'profile') {
          success({
            id: 'reported',
            title: t('reportedProfile'),
            description: blockedLine.trim() || undefined,
            dismissLabel,
          });
          return;
        }
        const body =
          target.type === 'comment'
            ? t('reportedComment')
            : target.type === 'reel'
              ? t('reportedReel')
              : t('reportedPost', { name });
        const phoneBody =
          target.type === 'comment'
            ? t('reportedCommentShort')
            : target.type === 'reel'
              ? t('reportedReelShort')
              : t('reportedPostShort');
        success({
          id: 'reported',
          title: t('reportedTitle'),
          description: body + blockedLine,
          phoneText: phoneBody + blockedLine,
          dismissLabel,
        });
      },
      sent(kind: FeedTarget['type'], people: readonly string[], groups: readonly string[]) {
        const recipients = format.list([
          ...people,
          ...groups.map((name) => t('groupRecipient', { name })),
        ]);
        const title =
          kind === 'reel' ? t('sentReel') : kind === 'profile' ? t('sentProfile') : t('sentPost');
        // Phones: "Post sent to Sarah Kelly and 1 group" on one line.
        const shortRecipients = format.list([
          ...people,
          ...(groups.length > 0 ? [t('groupCount', { count: groups.length })] : []),
        ]);
        success({
          id: 'sent',
          title,
          description: t('sentTo', { recipients }),
          phoneText: t('sentShort', { kind, recipients: shortRecipients }),
          dismissLabel,
        });
      },
      commentDeleted(kind: 'post' | 'reel') {
        success({
          id: 'comment-deleted',
          title: t('commentDeletedTitle'),
          description: kind === 'reel' ? t('commentDeletedReel') : t('commentDeletedPost'),
          dismissLabel,
        });
      },
      commentsToggled(isOff: boolean) {
        success({
          id: 'comments-toggled',
          title: isOff ? t('commentsOffTitle') : t('commentsOnTitle'),
          description: isOff ? t('commentsOffBody') : t('commentsOnBody'),
          dismissLabel,
        });
      },
      requestCancelled(person: Named) {
        success({
          id: `request-${person.id}`,
          title: t('requestCancelledTitle'),
          description: t('requestCancelledBody', { name: person.name }),
          dismissLabel,
        });
      },
      postDeleted() {
        success({
          id: 'post-deleted',
          title: t('postDeletedTitle'),
          description: t('postDeletedBody'),
          dismissLabel,
        });
      },
    };
  }, [t, format]);
}

export type SafetyToasts = ReturnType<typeof useSafetyToasts>;
