'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';

import { useFeedStore } from '../../lib/feed-store';
import { useFeedUi } from '../../lib/feed-ui-store';
import { isComposerState, REEL_STATES } from './composer-states';

/** The search parameter that opens the composer in one of its states. */
export const COMPOSER_PARAM = 'composer';

/**
 * Opens New post, Edit post or New reel in the state named by `?composer=<state>` (see
 * COMPOSER_STATES), once per value. Lets every state be reviewed, including ones the
 * sample data never reaches, such as a failed upload.
 */
export function ComposerPreviewOpener() {
  const params = useSearchParams();
  const value = params.get(COMPOSER_PARAM);
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!isComposerState(value) || handled.current === value) return;
    handled.current = value;
    useFeedUi.getState().open({
      kind: 'composer',
      mode: REEL_STATES.includes(value) ? 'reel' : 'post',
      editPostId: value === 'edit' ? useFeedStore.getState().myPosts[0]?.id : undefined,
      preview: value,
    });
  }, [value]);

  return null;
}
