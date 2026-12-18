'use client';

import { Deferred } from '@/components/ui/deferred';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useId, useMemo, useState, type CSSProperties } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { FieldMessage } from '@/components/ui/field-message';
import { ShellIcon } from '@/components/ui/icon';
import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import { cn } from '@/lib/utilities/cn';

import { isFeedLive } from '../../api';
import { COLLECTION_RULES, type ApiCollection } from '../../api/collections-contract';
import { useOwnSamplePosts } from '../../api/sample-collections-api';
import { useCollectionMutations } from '../../hooks/use-collection-queries';
import { ME_ID } from '../../lib/sample-feed';
import type { FeedPost } from '../../lib/types';
import {
  collectionProblem,
  normaliseCollectionTitle,
  titleProblem,
  type CollectionProblem,
} from './collection-errors';
import { useLivePersonPosts } from './use-live-profile';

const FOCUS = 'focus-visible:shadow-focus focus-visible:outline-none';

/** The still a tile shows: a photo, or a video's cover; none for words only. */
const thumbOf = (post: FeedPost): string => {
  const media = post.media[0];
  if (!media) return '';
  return media.kind === 'photo' ? media.src : media.poster;
};

type PickTileProps = {
  post: FeedPost;
  order: number | null;
  onToggle: () => void;
};

/** One of your posts with a tick and its place in the pick order when chosen. */
function PickTile({ post, order, onToggle }: PickTileProps) {
  const t = useTranslations('Feed.Collections');
  const thumb = thumbOf(post);
  const caption = post.caption.trim();
  const label = caption ? caption.slice(0, 80) : t('pickUntitled', { ago: post.ago });
  const isChosen = order !== null;
  return (
    <li>
      <button
        type="button"
        role="checkbox"
        aria-checked={isChosen}
        aria-label={label}
        onClick={onToggle}
        className={cn(
          'group relative block aspect-square w-full cursor-pointer overflow-hidden rounded-md bg-subtle transition-shadow duration-150 ease-out ring-inset',
          isChosen && 'ring-2 ring-action-primary',
          FOCUS,
        )}
      >
        {thumb ? (
          <Image
            src={thumb}
            alt=""
            fill
            unoptimized={/^https?:/.test(thumb)}
            sizes="(min-width: 768px) 160px, 33vw"
            className={cn(
              'object-cover transition-transform duration-150 ease-out motion-reduce:transition-none',
              isChosen && 'scale-95',
            )}
          />
        ) : (
          <span
            aria-hidden
            className="absolute inset-0 line-clamp-4 bg-brand-soft p-2 text-left text-caption text-fg"
          >
            {caption}
          </span>
        )}
        <span
          aria-hidden
          className={cn(
            'absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full border-2 text-caption font-semibold transition-transform duration-150 ease-out motion-reduce:transition-none',
            isChosen
              ? 'scale-100 border-transparent bg-action-primary text-white'
              : 'scale-90 border-white bg-black/20',
          )}
        >
          {isChosen ? order : null}
        </span>
      </button>
    </li>
  );
}

type PostPickerProps = {
  picked: readonly string[];
  onToggle: (id: string) => void;
  enabled: boolean;
};

/** As tall as the grid of square tiles will be: 3 a row on phones, 4 from tablets. */
function TilesSpace({ count }: { count: number }) {
  const rows = { '--rows-phone': Math.ceil(count / 3), '--rows-wide': Math.ceil(count / 4) };
  return (
    <div
      aria-hidden
      style={rows as CSSProperties}
      className="aspect-[3/var(--rows-phone)] w-full md:aspect-[4/var(--rows-wide)]"
    />
  );
}

type OwnPosts = Pick<
  ReturnType<typeof useLivePersonPosts>,
  'posts' | 'isLoading' | 'isError' | 'retry' | 'hasMore' | 'loadMore' | 'isLoadingMore'
>;

/** Your posts to pick from: the API's a page at a time, or the sample's all at once. */
function useOwnPosts(enabled: boolean): OwnPosts {
  const isLive = isFeedLive();
  const live = useLivePersonPosts(ME_ID, isLive && enabled);
  const sample = useOwnSamplePosts();
  if (isLive) return live;
  return {
    posts: sample,
    isLoading: false,
    isError: false,
    retry: () => undefined,
    hasMore: false,
    loadMore: () => undefined,
    isLoadingMore: false,
  };
}

/** Your own posts and reels, newest first, a page at a time. */
function PostPicker({ picked, onToggle, enabled }: PostPickerProps) {
  const t = useTranslations('Feed.Collections');
  const live = useOwnPosts(enabled);
  const posts = useMemo(() => live.posts.filter((post) => post.status !== 'removed'), [live.posts]);
  if (live.isLoading) {
    return (
      <p role="status" className="py-6 text-center text-body-sm text-fg-secondary">
        {t('loading')}
      </p>
    );
  }
  if (posts.length === 0 && live.isError) {
    return (
      <div className="flex flex-col items-center gap-2 py-6">
        <p className="text-body-sm text-fg-secondary">{t('postsError')}</p>
        <Button variant="secondary" size="sm" onClick={live.retry}>
          {t('retry')}
        </Button>
      </div>
    );
  }
  if (posts.length === 0) {
    return <p className="py-6 text-center text-body-sm text-fg-secondary">{t('noPosts')}</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      {/* The tiles follow a frame after the popup (in a space as tall), so it opens at once. */}
      <Deferred fallback={<TilesSpace count={posts.length} />}>
        <ul className="grid grid-cols-3 gap-1.5 md:grid-cols-4 md:gap-2">
          {posts.map((post) => {
            const index = picked.indexOf(post.id);
            return (
              <PickTile
                key={post.id}
                post={post}
                order={index === -1 ? null : index + 1}
                onToggle={() => onToggle(post.id)}
              />
            );
          })}
        </ul>
      </Deferred>
      {live.hasMore ? (
        <Button
          variant="secondary"
          size="sm"
          className="self-center"
          onClick={live.loadMore}
          isLoading={live.isLoadingMore}
        >
          {t('morePosts')}
        </Button>
      ) : null}
    </div>
  );
}

type EditorProps = {
  /** null: closed. `create`: New collection. A collection: Edit. */
  target: 'create' | ApiCollection | null;
  onClose: () => void;
  onSaved?: (collection: ApiCollection) => void;
};

/** The form inside the popup, mounted afresh each time it opens. */
type EditorFormProps = Omit<EditorProps, 'target'> & {
  target: 'create' | ApiCollection;
  titleId: string;
};

function EditorForm({ target, onClose, onSaved, titleId }: EditorFormProps) {
  const t = useTranslations('Feed.Collections');
  const dismissLabel = useTranslations('Feed.ProfileToasts')('dismiss');
  const isNew = target === 'create';
  const [title, setTitle] = useState(isNew ? '' : target.title);
  const [picked, setPicked] = useState<readonly string[]>(isNew ? [] : target.postIds);
  const [problem, setProblem] = useState<CollectionProblem | null>(null);
  const { create, update } = useCollectionMutations();
  const isSaving = create.isPending || update.isPending;

  const toggle = (id: string) => {
    setProblem((current) => (current?.field === 'form' ? null : current));
    if (picked.includes(id)) {
      setPicked(picked.filter((entry) => entry !== id));
      return;
    }
    if (picked.length >= COLLECTION_RULES.maxPosts) {
      setProblem({
        field: 'form',
        key: 'errors.tooManyPosts',
        values: { max: COLLECTION_RULES.maxPosts },
      });
      return;
    }
    setPicked([...picked, id]);
  };

  const submit = async () => {
    const local = titleProblem(title);
    if (local) {
      setProblem(local);
      return;
    }
    const name = normaliseCollectionTitle(title);
    try {
      const saved = isNew
        ? await create.mutateAsync({ title: name, postIds: [...picked] })
        : await update.mutateAsync({
            id: target.id,
            changes: { title: name, postIds: [...picked] },
          });
      notify.success({ title: t(isNew ? 'toasts.created' : 'toasts.saved'), dismissLabel });
      onSaved?.(saved);
      onClose();
    } catch (error: unknown) {
      setProblem(collectionProblem(error, name));
    }
  };

  const titleError = problem?.field === 'title' ? t(problem.key, problem.values) : undefined;
  const formError = problem?.field === 'form' ? t(problem.key, problem.values) : null;
  const length = normaliseCollectionTitle(title).length;

  return (
    <form
      noValidate
      className="flex flex-col gap-4 md:gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="flex items-start justify-between gap-4">
        <h2 id={titleId} className="text-h4 font-semibold text-fg md:text-h3">
          {t(isNew ? 'newTitle' : 'editTitle')}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('close')}
          className={cn(
            '-m-1 grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-icon transition-colors duration-150 ease-out hover:bg-subtle max-md:hidden',
            FOCUS,
          )}
        >
          <ShellIcon name="x" size={18} />
        </button>
      </div>
      <TextField
        label={t('nameLabel')}
        name="title"
        value={title}
        placeholder={t('namePlaceholder')}
        autoComplete="off"
        data-autofocus
        error={titleError}
        footer={
          <p
            className={cn(
              'text-caption',
              length > COLLECTION_RULES.titleMax ? 'text-danger' : 'text-fg-tertiary',
            )}
          >
            {t('nameCount', { count: length, max: COLLECTION_RULES.titleMax })}
          </p>
        }
        onChange={(event) => {
          setTitle(event.target.value);
          if (problem?.field === 'title') setProblem(null);
        }}
      />
      <fieldset className="flex min-w-0 flex-col gap-3">
        <legend className="flex w-full items-baseline justify-between gap-2 text-body-md font-medium text-fg">
          <span>{t('choose')}</span>
          <span aria-live="polite" className="text-body-sm font-normal text-fg-secondary">
            {t('chosen', { count: picked.length })}
          </span>
        </legend>
        <p className="-mt-1 text-body-sm text-fg-secondary">{t('chooseHint')}</p>
        <div className="max-h-[45dvh] overflow-y-auto md:max-h-[360px]">
          <PostPicker picked={picked} onToggle={toggle} enabled />
        </div>
      </fieldset>
      {formError ? <FieldMessage>{formError}</FieldMessage> : null}
      <DialogActions>
        <Button variant="secondary" size="md" onClick={onClose} className="max-md:h-12">
          {t('cancel')}
        </Button>
        <Button
          type="submit"
          size="md"
          className="max-md:h-12"
          isLoading={isSaving}
          loadingLabel={t(isNew ? 'creating' : 'saving')}
        >
          {t(isNew ? 'create' : 'save')}
        </Button>
      </DialogActions>
    </form>
  );
}

/**
 * New collection and Edit collection: a name (1 to 40 characters, one of a kind among yours)
 * and your own posts, in the order you pick them. A popup on tablet and desktop, a sheet that
 * slides up on phones.
 */
export function CollectionEditor({ target, onClose, onSaved }: EditorProps) {
  const titleId = useId();
  // The sheet slides away with its content still in it.
  const [shown, setShown] = useState(target);
  if (target !== null && target !== shown) setShown(target);
  const key = shown === null ? 'none' : shown === 'create' ? 'create' : shown.id;
  return (
    <Dialog
      open={target !== null}
      labelledBy={titleId}
      onDismiss={onClose}
      onClosed={() => setShown(null)}
      isSheetOnPhone
      className="md:w-[560px]"
    >
      {shown === null ? null : (
        <EditorForm
          key={key}
          target={shown}
          titleId={titleId}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
    </Dialog>
  );
}
