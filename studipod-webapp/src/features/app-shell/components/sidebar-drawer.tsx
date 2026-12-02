'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { cn } from '@/lib/utilities/cn';

import type { ShellData } from '../lib/shell-data';
import { Sidebar } from './sidebar';

type SidebarDrawerProps = {
  open: boolean;
  onClose: () => void;
  data: ShellData;
};

/**
 * Tablet (768–1023): the full sidebar over the page (design "Tablet / Sidebar open over the
 * page"), opened from the rail's logo. It closes from its panel button, a tap on the scrim,
 * Escape or choosing a link. A native modal <dialog> traps focus and returns it on close.
 *
 * Motion: slides in from the left on the drawer curve (300ms) as the scrim fades; it leaves
 * the same way, faster. Reduced motion keeps only the fade.
 */
export function SidebarDrawer({ open, onClose, data }: SidebarDrawerProps) {
  const t = useTranslations('Shell');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [isClosing, setIsClosing] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    setIsClosing(!open);
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (open) {
      if (!dialog.open) dialog.showModal();
      return undefined;
    }
    if (!dialog.open) return undefined;
    const animations = dialog.getAnimations?.() ?? [];
    let cancelled = false;
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (cancelled) return;
      dialog.close();
      setIsClosing(false);
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-label={t('Nav.label')}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      data-closing={isClosing || undefined}
      className={cn(
        'fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[264px] max-w-none overflow-visible bg-canvas p-0 shadow-elevation-xl backdrop:bg-overlay lg:hidden',
        'open:animate-in open:ease-drawer open:animation-duration-300 open:slide-in-from-left',
        'open:backdrop:animate-in open:backdrop:animation-duration-300 open:backdrop:fade-in-0',
        'data-closing:animate-out data-closing:duration-200 data-closing:ease-out data-closing:fill-mode-forwards data-closing:slide-out-to-left',
        'data-closing:backdrop:animate-out data-closing:backdrop:duration-200 data-closing:backdrop:fade-out-0',
        'motion-reduce:open:slide-in-from-left-0 motion-reduce:data-closing:slide-out-to-left-0',
      )}
    >
      {open || isClosing ? (
        <Sidebar
          data={data}
          isCollapsed={false}
          onToggle={onClose}
          onNavigate={onClose}
          className="border-r-0"
        />
      ) : null}
    </dialog>
  );
}
