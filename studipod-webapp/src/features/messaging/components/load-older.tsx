'use client';

import { useTranslations } from 'next-intl';
import { useLayoutEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';

type LoadOlderProps = {
  /** The thread's first item: it changes when an older page arrives. */
  firstItemId: string | undefined;
  /** What scrolls the thread: its pane on tablet and desktop, the page on phones. */
  getScroller: () => HTMLElement | null;
  /** Loads the page before the oldest message shown; false when it couldn't. */
  onLoad: () => Promise<boolean>;
};

/**
 * "Load older messages" at the top of a live thread. Older messages appear above without
 * moving what you were reading: the scroll position is kept by the height they add.
 */
export function LoadOlder({ firstItemId, getScroller, onLoad }: LoadOlderProps) {
  const t = useTranslations('Messages.thread');
  const [state, setState] = useState<'idle' | 'loading' | 'failed'>('idle');
  const anchor = useRef<{ height: number; top: number } | null>(null);

  useLayoutEffect(() => {
    const kept = anchor.current;
    const scroller = getScroller();
    if (!kept || !scroller) return;
    anchor.current = null;
    scroller.scrollTop = kept.top + (scroller.scrollHeight - kept.height);
  }, [firstItemId, getScroller]);

  const load = async () => {
    if (state === 'loading') return;
    const scroller = getScroller();
    anchor.current = scroller ? { height: scroller.scrollHeight, top: scroller.scrollTop } : null;
    setState('loading');
    const isLoaded = await onLoad();
    if (!isLoaded) anchor.current = null;
    setState(isLoaded ? 'idle' : 'failed');
  };

  return (
    <div className="flex animate-fade-in flex-col items-center gap-2 pb-2">
      {state === 'failed' ? (
        <p role="alert" className="text-center text-body-sm text-fg-secondary">
          {t('olderFailed')}
        </p>
      ) : null}
      <Button
        variant="secondary"
        size="sm"
        onClick={() => void load()}
        isLoading={state === 'loading'}
        loadingLabel={t('loadingOlder')}
        className="max-md:h-10"
      >
        {t('loadOlder')}
      </Button>
    </div>
  );
}
