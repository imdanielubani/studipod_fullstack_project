'use client';

import { useQuery } from '@tanstack/react-query';
import { ImageIcon, ImageOff } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { DialogFrame } from '@/features/examination-management/components/shared/dialogs';

import { loadSupportApi } from '../../api';
import { supportKeys } from '../../api/queries';

/**
 * The screenshot's bytes, fetched with the access token (it's never a public link), as an
 * object URL that is revoked when the bytes change or the message leaves the screen.
 */
export function useScreenshotUrl(
  ticketId: string,
  messageId: string,
): {
  url: string | null;
  isError: boolean;
} {
  const query = useQuery({
    queryKey: supportKeys.screenshot(ticketId, messageId),
    queryFn: async () => (await loadSupportApi()).getScreenshot(ticketId, messageId),
    staleTime: Infinity,
    gcTime: 0,
  });
  const blob = query.data;
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!blob || typeof URL.createObjectURL !== 'function') return undefined;
    const next = URL.createObjectURL(blob);
    let isCurrent = true;
    // Shown once the URL exists; a strict-mode remount makes a fresh one after the revoke.
    void Promise.resolve().then(() => {
      if (isCurrent) setUrl(next);
    });
    return () => {
      isCurrent = false;
      URL.revokeObjectURL(next);
      setUrl(null);
    };
  }, [blob]);

  return { url, isError: query.isError };
}

/** A screenshot thumbnail on a message; click it to see it full size. */
export function TicketScreenshot({
  ticketId,
  messageId,
  authorName,
}: {
  ticketId: string;
  messageId: string;
  authorName: string;
}) {
  const { url, isError } = useScreenshotUrl(ticketId, messageId);
  const [isOpen, setIsOpen] = useState(false);
  const label = `Screenshot from ${authorName}`;

  if (isError) {
    return (
      <p className="flex items-center gap-2 rounded-lg border border-dashed border-line-strong px-3 py-2 text-caption text-fg-secondary">
        <ImageOff aria-hidden className="size-4 shrink-0" />
        We couldn’t load the screenshot.
      </p>
    );
  }
  if (!url) return <Skeleton className="h-28 w-44 rounded-lg" aria-label="Loading screenshot" />;

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-haspopup="dialog"
        aria-label={`${label}, open full size`}
        className="group block w-fit overflow-hidden rounded-lg border border-line bg-canvas focus-visible:shadow-focus focus-visible:outline-none"
      >
        {/* An object URL: next/image can't optimise it, so a plain img is right here. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={label}
          className="max-h-40 max-w-[240px] object-cover transition-transform duration-200 ease-ui-out group-hover:scale-[1.03]"
        />
      </button>
      {isOpen ? (
        <DialogFrame
          open
          onClose={() => setIsOpen(false)}
          icon={ImageIcon}
          tone="neutral"
          size="lg"
          title={label}
          description="Only the support team can see this."
          footer={
            <Button variant="secondary" onClick={() => setIsOpen(false)}>
              Close
            </Button>
          }
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt={label}
            className="mx-auto max-h-[70vh] w-auto max-w-full rounded-lg border border-line"
          />
        </DialogFrame>
      ) : null}
    </>
  );
}
