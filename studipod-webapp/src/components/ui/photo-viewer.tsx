'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { BodyPortal } from './body-portal';

type PhotoViewerProps = {
  photoUrl: string;
  /** The person's full name, for the popup's name and the photo's description. */
  name: string;
  /** The X, Escape or a click on the dark space around the photo. */
  onClose: () => void;
};

/**
 * Someone's profile photo, large, on a dark screen: as big as fits (560px at most on tablet
 * and desktop, nearly the full width on phones), with an X in the top right corner. Escape
 * or a click anywhere around the photo closes it too. The page behind stays still while it
 * is open. The photo grows in from 96% and rises 8px over 200ms; it closes at once.
 */
export function PhotoViewer({ photoUrl, name, onClose }: PhotoViewerProps) {
  const t = useTranslations('Common.photoViewer');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (!dialog.open) dialog.showModal();
    closeRef.current?.focus();
    // Phones scroll the page itself: keep it from moving behind the photo.
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => {
      root.style.overflow = previousOverflow;
      if (dialog.open) dialog.close();
    };
  }, []);

  // The dialog closes before the caller moves focus back, so the page is no longer inert.
  const close = () => {
    dialogRef.current?.close();
    onClose();
  };

  return (
    <BodyPortal>
      <dialog
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('label', { name })}
        tabIndex={-1}
        // React passes events up to the avatar's own parents (a profile popup), which must
        // not close as well.
        onCancel={(event) => {
          event.preventDefault();
          event.stopPropagation();
          close();
        }}
        onClick={(event) => {
          event.stopPropagation();
          if (event.target === event.currentTarget) close();
        }}
        className={cn(
          'fixed inset-0 m-0 grid h-dvh max-h-none w-screen max-w-none place-items-center overflow-hidden overscroll-contain p-4 md:p-16',
          'bg-black/85 backdrop:bg-transparent focus:outline-none',
        )}
      >
        {/* A photo from the public storage bucket, already sized by the backend. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photoUrl}
          alt={t('label', { name })}
          className={cn(
            'h-auto max-h-[calc(100dvh-128px)] w-full max-w-full rounded-2xl bg-subtle object-contain md:w-auto md:max-w-[560px]',
            'animate-in ease-out animation-duration-200 slide-in-from-bottom-2 zoom-in-96',
          )}
        />
        <button
          ref={closeRef}
          type="button"
          onClick={close}
          aria-label={t('close')}
          className="fixed top-3 right-3 grid size-11 cursor-pointer place-items-center rounded-full text-white transition-colors duration-150 ease-out hover:bg-white/10 focus-visible:shadow-focus focus-visible:outline-none md:top-6 md:right-6"
        >
          <ShellIcon name="x" size={24} />
        </button>
      </dialog>
    </BodyPortal>
  );
}

type ViewablePhotoProps = {
  /** Their photo, or null when they only have initials: then nothing opens. */
  photoUrl: string | null | undefined;
  name: string;
  className?: string;
  /** The avatar as it shows on the page. */
  children: ReactNode;
};

/**
 * A profile avatar that opens the photo large when clicked or tapped, only when there is a
 * real photo (not initials, and not one that failed to load). Focus comes back to the
 * avatar when the photo closes.
 */
export function ViewablePhoto({ photoUrl, name, className, children }: ViewablePhotoProps) {
  const t = useTranslations('Common.photoViewer');
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const viewableUrl = photoUrl && photoUrl !== failedUrl ? photoUrl : null;

  return (
    // A photo that fails to load shows initials instead, and stops opening.
    <span
      className={cn('relative inline-grid shrink-0 rounded-full', className)}
      onErrorCapture={() => setFailedUrl(photoUrl ?? null)}
    >
      {children}
      {viewableUrl ? (
        <>
          <button
            ref={triggerRef}
            type="button"
            aria-haspopup="dialog"
            aria-label={t('view', { name })}
            onClick={() => setIsOpen(true)}
            className="absolute inset-0 cursor-pointer rounded-full focus-visible:shadow-focus focus-visible:outline-none"
          />
          {isOpen ? (
            <PhotoViewer
              photoUrl={viewableUrl}
              name={name}
              onClose={() => {
                setIsOpen(false);
                triggerRef.current?.focus();
              }}
            />
          ) : null}
        </>
      ) : null}
    </span>
  );
}
