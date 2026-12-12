'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Dialog } from '@/components/ui/dialog';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import type { Attachment } from '../api/contract';
import { sizeLabel } from './composer-file';

/** Tallest a photo shows in the thread (px); taller photos are cropped to fit. */
const PHOTO_MAX_HEIGHT = 320;

type AttachmentViewProps = {
  attachment: Attachment;
  /** Inside your own blue bubble. */
  isOnBrand: boolean;
  /** Still uploading: shown from this device, slightly faded. */
  isPending?: boolean;
};

/**
 * A message's file inside its bubble: a photo (choosing it opens it large) or a PDF card
 * that opens it in a new tab. Links are short-lived and signed; a thread reload brings new
 * ones.
 */
export function AttachmentView({ attachment, isOnBrand, isPending = false }: AttachmentViewProps) {
  return attachment.kind === 'image' ? (
    <PhotoView attachment={attachment} isPending={isPending} />
  ) : (
    <PdfCard attachment={attachment} isOnBrand={isOnBrand} isPending={isPending} />
  );
}

function PhotoView({ attachment, isPending }: { attachment: Attachment; isPending: boolean }) {
  const t = useTranslations('Messages.file');
  const [isOpen, setIsOpen] = useState(false);
  const titleId = useId();
  const ratio =
    attachment.width && attachment.height ? `${attachment.width} / ${attachment.height}` : '4 / 3';

  if (!attachment.url) {
    return (
      <p className="flex items-center gap-2 rounded-lg bg-subtle px-3 py-2 text-body-sm text-fg-secondary">
        <ShellIcon name="alert" size={16} className="shrink-0" />
        {t('unavailable')}
      </p>
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        disabled={isPending}
        aria-label={t('openPhoto', { name: attachment.name })}
        className={cn(
          'block w-[min(280px,65vw)] max-w-full cursor-zoom-in overflow-hidden rounded-xl bg-subtle',
          'transition-[opacity,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:active:scale-100',
          'focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-default',
          isPending && 'opacity-70',
        )}
        style={{ aspectRatio: ratio, maxHeight: PHOTO_MAX_HEIGHT }}
      >
        {/* Signed, short-lived links (and previews made on this device): not for next/image. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={attachment.url}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full animate-fade-in object-cover"
        />
      </button>
      <Dialog
        open={isOpen}
        labelledBy={titleId}
        onDismiss={() => setIsOpen(false)}
        className="md:w-[min(960px,92vw)]"
      >
        <div className="flex items-center gap-3">
          <h2 id={titleId} className="min-w-0 flex-1 truncate text-body-md font-semibold text-fg">
            {attachment.name}
          </h2>
          {/* The API's download link saves it under its name; a photo still on this device
              (or the sample) is saved with the `download` attribute. */}
          <a
            href={attachment.downloadUrl ?? attachment.url}
            download={attachment.downloadUrl ? undefined : attachment.name}
            className="shrink-0 rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            {t('download')}
          </a>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label={t('close')}
            data-autofocus
            className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-icon-strong transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none max-md:size-11"
          >
            <ShellIcon name="x" size={18} />
          </button>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={attachment.url}
          alt={attachment.name}
          className="max-h-[75vh] w-full animate-pop rounded-lg object-contain"
        />
      </Dialog>
    </>
  );
}

function PdfCard({
  attachment,
  isOnBrand,
  isPending,
}: {
  attachment: Attachment;
  isOnBrand: boolean;
  isPending: boolean;
}) {
  const t = useTranslations('Messages.file');
  const content = (
    <>
      <span
        className={cn(
          'grid size-10 shrink-0 place-items-center rounded-md',
          isOnBrand ? 'bg-on-brand/20 text-on-brand' : 'bg-brand-soft text-icon-brand',
        )}
      >
        <ShellIcon name="file" size={20} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col text-left">
        <span className="truncate text-body-sm font-medium">{attachment.name}</span>
        <span className={cn('text-caption', isOnBrand ? 'text-on-brand/80' : 'text-fg-tertiary')}>
          {isPending
            ? t('sending')
            : attachment.url
              ? t('pdf', { size: sizeLabel(attachment.sizeBytes) })
              : t('unavailable')}
        </span>
      </span>
    </>
  );
  const card = cn(
    'flex w-[min(280px,65vw)] max-w-full items-center rounded-lg',
    isOnBrand ? 'bg-on-brand/15 text-on-brand' : 'bg-subtle text-fg',
  );
  const pressable = cn(
    'transition-[background-color,transform] duration-150 ease-out active:scale-[0.97] motion-reduce:active:scale-100',
    'focus-visible:shadow-focus focus-visible:outline-none',
    isOnBrand ? 'hover:bg-on-brand/25' : 'hover:bg-line',
  );
  if (!attachment.url || isPending) {
    return <div className={cn(card, 'gap-3 px-2.5 py-2')}>{content}</div>;
  }
  return (
    <div className={card}>
      <a
        href={attachment.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t('open', { name: attachment.name })}
        className={cn('flex min-w-0 flex-1 items-center gap-3 rounded-lg py-2 pl-2.5', pressable)}
      >
        {content}
      </a>
      {/* The API's download link saves it under its name; a PDF still on this device (or the
          sample) is saved with the `download` attribute. */}
      <a
        href={attachment.downloadUrl ?? attachment.url}
        download={attachment.downloadUrl ? undefined : attachment.name}
        aria-label={t('downloadFile', { name: attachment.name })}
        title={t('download')}
        className={cn(
          'mx-1 grid size-9 shrink-0 animate-fade-in place-items-center rounded-md max-md:size-11',
          isOnBrand ? 'text-on-brand' : 'text-icon-strong',
          pressable,
        )}
      >
        <ShellIcon name="download" size={18} />
      </a>
    </div>
  );
}
