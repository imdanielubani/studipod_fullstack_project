'use client';

import { useTranslations } from 'next-intl';
import { useId, useRef, useState, type RefObject } from 'react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { feedPerson, ME_ID } from '../../lib/sample-feed';
import { FeedAvatar } from '../feed-avatar';
import { useAudienceCopy } from './audience-copy';
import { AudiencePicker } from './audience-picker';
import { IconButton, PHONE_BAR } from './composer-frame';
import { CAPTION_MAX, MAX_MEDIA, shareBlocker } from './composer-model';
import type { PreviewUi } from './composer-states';
import { MediaSection } from './media-section';
import type { PostDraftControls } from './use-post-draft';

type ComposeStepProps = {
  controls: PostDraftControls;
  isEdit: boolean;
  titleId: string;
  isSharing: boolean;
  hasShareFailed: boolean;
  initialUi: PreviewUi;
  onRequestClose: () => void;
  onShare: () => void;
  onCrop: () => void;
  onDescribe: (id: string) => void;
  openPicker: (accept: string) => void;
};

/**
 * New post and Edit post (design 20B · Feed, section 6). Tablet and desktop: title and
 * close, you and who can see it, Photos and videos, the caption with its counter, Turn off
 * comments, then the footer line with Cancel and Share post. Phones: a full-screen page with
 * Share in the top bar, the caption first, and Photo or video and Comments in a bar at the
 * bottom.
 */
export function ComposeStep(props: ComposeStepProps) {
  const { controls, isEdit, titleId, isSharing, hasShareFailed, initialUi } = props;
  const t = useTranslations('Feed.Composer');
  const { draft, dispatch } = controls;
  const me = feedPerson(ME_ID);
  const captionId = useId();
  const footerId = useId();
  const phoneAddRef = useRef<HTMLButtonElement>(null);
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(initialUi.menu === 'add');
  const copy = useAudienceCopy(draft.audience);
  const blocker = shareBlocker(draft.media, draft.caption);
  const isDisabled = !!blocker || isSharing;

  let footer = copy.shared;
  if (blocker?.type === 'empty') footer = t('footer.empty');
  if (blocker?.type === 'captionOnly') footer = t('footer.captionOnly');
  if (blocker?.type === 'uploading') footer = t('footer.uploading');
  // Too big keeps the audience line: the red message under the photos already says what to do.
  if (blocker?.type === 'failed') {
    const kind = draft.media[blocker.index - 1]?.kind ?? 'photo';
    footer = t('footer.failed', { kind, index: blocker.index });
  }
  if (isEdit && !blocker) footer = t('footer.edited');

  let shareLabel = isEdit ? t('saveChanges') : t('sharePost');
  if (hasShareFailed) shareLabel = t('tryAgain');
  const busyLabel = isEdit ? t('saving') : t('sharing');

  return (
    <div className="flex flex-col max-md:min-h-dvh">
      <header className={cn('flex items-center gap-1 px-6 pt-6 pb-4', PHONE_BAR)}>
        <IconButton
          icon="x"
          label={t('close')}
          onClick={props.onRequestClose}
          className="md:hidden"
        />
        <h2 id={titleId} className="flex-1 text-h3 font-semibold text-fg max-md:text-h4">
          {isEdit ? t('editTitle') : t('newTitle')}
        </h2>
        <Button
          size="sm"
          onClick={props.onShare}
          disabled={isDisabled}
          isLoading={isSharing}
          aria-describedby={footerId}
          className="h-9 md:hidden"
        >
          {hasShareFailed ? t('retryShort') : isEdit ? t('saveShort') : t('share')}
        </Button>
        <IconButton
          icon="x"
          label={t('close')}
          onClick={props.onRequestClose}
          className="-my-1 -mr-2 max-md:hidden"
        />
      </header>

      <div className="flex flex-1 flex-col gap-4 px-6 max-md:px-4 max-md:pt-4">
        <div className="order-1 flex items-center gap-3">
          <FeedAvatar person={me} size={40} />
          <div className="flex min-w-0 flex-col items-start gap-1">
            <span className="text-body-md font-medium text-fg">{me.name}</span>
            <AudiencePicker
              choice={draft.audience}
              onChange={(audience) => dispatch({ type: 'audience', audience })}
              initialPanel={
                initialUi.menu === 'audience'
                  ? 'menu'
                  : initialUi.dialog === 'exams'
                    ? 'exams'
                    : undefined
              }
            />
          </div>
        </div>

        <div className="order-3 max-md:flex-1 md:order-2">
          <MediaSection
            controls={controls}
            openPicker={props.openPicker}
            onDescribe={props.onDescribe}
            onCrop={props.onCrop}
            addMenuOpen={isAddMenuOpen}
            setAddMenuOpen={setIsAddMenuOpen}
            phoneAddRef={phoneAddRef}
          />
        </div>

        <div className="order-2 flex flex-col gap-1 md:order-3 md:gap-1.5">
          <label htmlFor={captionId} className="sr-only">
            {t('captionLabel')}
          </label>
          <textarea
            id={captionId}
            value={draft.caption}
            maxLength={CAPTION_MAX}
            onChange={(event) => dispatch({ type: 'caption', caption: event.target.value })}
            placeholder={t('captionPlaceholder')}
            data-autofocus
            className="min-h-[132px] w-full resize-none rounded-lg border border-line-strong bg-surface px-3 py-2.5 text-body-md text-fg outline-none placeholder:text-fg-tertiary focus:border-line-brand focus:shadow-focus max-md:[field-sizing:content] max-md:max-h-[40dvh] max-md:min-h-6 max-md:border-0 max-md:px-0 max-md:py-0 max-md:focus:shadow-none"
          />
          <p className="text-right text-caption text-fg-tertiary tabular-nums max-md:hidden">
            {t('counter', {
              count: draft.caption.length.toLocaleString('en-GB'),
              max: CAPTION_MAX.toLocaleString('en-GB'),
            })}
          </p>
        </div>

        <div className="order-4 max-md:hidden">
          <Checkbox
            label={t('turnOffComments')}
            labelClassName="text-body-md text-fg"
            checked={draft.areCommentsOff}
            onChange={(event) =>
              dispatch({ type: 'comments', areCommentsOff: event.target.checked })
            }
          />
        </div>

        {hasShareFailed ? (
          <div
            role="alert"
            className="order-5 flex animate-enter items-start gap-2 rounded-lg border border-danger-subtle bg-danger-bg px-3 py-2.5 text-body-sm text-fg max-md:order-first"
          >
            <ShellIcon name="alert" size={16} className="mt-0.5 text-icon-danger" />
            <p>
              <span className="max-md:hidden">{t('couldntShare')}</span>
              <span className="md:hidden">{t('couldntSharePhone')}</span>
            </p>
          </div>
        ) : null}
      </div>

      <footer className="flex items-center gap-3 px-6 pt-4 pb-6 max-md:hidden">
        <p id={footerId} className="flex-1 text-caption text-fg-secondary">
          {footer}
        </p>
        <Button variant="secondary" size="md" onClick={props.onRequestClose}>
          {t('cancel')}
        </Button>
        <Button
          size="md"
          onClick={props.onShare}
          disabled={isDisabled}
          isLoading={isSharing}
          loadingLabel={busyLabel}
          aria-describedby={footerId}
        >
          {shareLabel}
        </Button>
      </footer>

      <PhoneToolbar
        controls={controls}
        phoneAddRef={phoneAddRef}
        onAdd={() => setIsAddMenuOpen(true)}
        onCrop={props.onCrop}
        footer={footer}
      />
    </div>
  );
}

type PhoneToolbarProps = {
  controls: PostDraftControls;
  phoneAddRef: RefObject<HTMLButtonElement | null>;
  onAdd: () => void;
  onCrop: () => void;
  footer: string;
};

const TOOL =
  'inline-flex h-11 cursor-pointer items-center gap-2 rounded-md px-2 text-body-md text-fg transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:text-fg-disabled disabled:hover:bg-transparent';

/** Phones: the counter and the Photo or video, Comments and Size buttons pinned to the bottom. */
function PhoneToolbar({ controls, phoneAddRef, onAdd, onCrop, footer }: PhoneToolbarProps) {
  const t = useTranslations('Feed.Composer');
  const { draft, dispatch } = controls;
  const count = draft.caption.length.toLocaleString('en-GB');
  const isFull = draft.media.length >= MAX_MEDIA;
  const needsMedia = shareBlocker(draft.media, draft.caption)?.type === 'captionOnly';
  return (
    <div className="sticky bottom-0 flex flex-col bg-surface md:hidden">
      <p className="sr-only">{footer}</p>
      <p className="px-4 pb-0.5 text-right text-caption text-fg-tertiary tabular-nums">
        {t('counter', { count, max: CAPTION_MAX.toLocaleString('en-GB') })}
      </p>
      {needsMedia ? (
        <div
          role="alert"
          className="mx-4 mb-1 flex animate-enter items-start gap-2 rounded-lg border border-danger-subtle bg-danger-bg px-3 py-2.5 text-body-sm text-danger-fg"
        >
          <ShellIcon name="alert" size={16} className="mt-0.5 shrink-0 text-icon-danger" />
          <p>{t('messages.captionOnly')}</p>
        </div>
      ) : null}
      <div className="flex items-center gap-1 border-t border-line px-2 pt-2 pb-[max(8px,env(safe-area-inset-bottom))]">
        <button
          ref={phoneAddRef}
          type="button"
          onClick={onAdd}
          aria-haspopup="menu"
          disabled={isFull}
          className={cn(TOOL, needsMedia && 'ring-2 ring-[var(--color-icon-brand)] ring-inset')}
        >
          <ShellIcon
            name="image"
            size={20}
            className={isFull ? 'text-fg-disabled' : 'text-icon-brand'}
          />
          {t('photoOrVideo')}
        </button>
        <button
          type="button"
          aria-pressed={draft.areCommentsOff}
          onClick={() => dispatch({ type: 'comments', areCommentsOff: !draft.areCommentsOff })}
          className={TOOL}
        >
          <ShellIcon
            name="comment"
            size={20}
            className={draft.areCommentsOff ? 'text-icon' : 'text-icon-brand'}
          />
          {draft.areCommentsOff ? t('commentsOff') : t('commentsAllowed')}
        </button>
        {draft.media.length > 0 && !controls.isSizeLocked ? (
          <button type="button" onClick={onCrop} aria-label={t('editSize')} className={TOOL}>
            <ShellIcon name="layers" size={20} className="text-icon-brand" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
