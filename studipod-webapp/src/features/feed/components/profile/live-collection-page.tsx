'use client';

import { useMyPostsPrefetch } from '../../hooks/use-feed-prefetch';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { ShellIcon } from '@/components/ui/icon';
import { notify } from '@/components/ui/toast';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { isApiError } from '@/lib/api/api-error';
import { cn } from '@/lib/utilities/cn';

import { screenId } from '../../api/adapt';
import type { ApiCollection } from '../../api/collections-contract';
import {
  collectionKeys,
  toCollection,
  useCollectionMutations,
  useCollectionQuery,
} from '../../hooks/use-collection-queries';
import { useFeedCache } from '../../lib/feed-cache';
import { profileHref } from '../../lib/feed-routes';
import { useFeedStore } from '../../lib/feed-store';
import { feedPerson, ME_ID } from '../../lib/feed-people';
import { CollectionEditor } from './collection-editor';
import { CollectionHeader } from './collection-page';
import { CollectionReportDialog } from './collection-report-dialog';
import { PROFILE_COLUMN } from './person-profile-page';
import { GridFooter, GridSkeleton, PostGrid, postItems, ProfileEmpty } from './profile-grid';
import { ProfileMenu } from './profile-menu';
import { ProfileError, ProfileUnavailable } from './profile-states';

type DeleteDialogProps = {
  collection: ApiCollection | null;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

/** "Delete “Physics notes”?" The posts stay on your profile. */
function DeleteDialog({ collection, isDeleting, onCancel, onConfirm }: DeleteDialogProps) {
  const t = useTranslations('Feed.Collections');
  const titleId = useId();
  const bodyId = useId();
  // The title stays while the popup closes.
  const [title, setTitle] = useState(collection?.title ?? '');
  if (collection && collection.title !== title) setTitle(collection.title);
  return (
    <Dialog
      open={collection !== null}
      labelledBy={titleId}
      describedBy={bodyId}
      {...(isDeleting ? {} : { onDismiss: onCancel })}
      isAlert
    >
      <h2 id={titleId} className="text-h4 font-semibold break-words text-fg md:text-h3">
        {t('deleteTitle', { title })}
      </h2>
      <p id={bodyId} className="-mt-2 text-body-md text-fg-secondary">
        {t('deleteBody')}
      </p>
      <DialogActions>
        <Button
          variant="secondary"
          size="md"
          onClick={onCancel}
          disabled={isDeleting}
          className="max-md:h-12"
          data-autofocus
        >
          {t('cancel')}
        </Button>
        <Button
          variant="danger"
          size="md"
          onClick={onConfirm}
          isLoading={isDeleting}
          loadingLabel={t('deleting')}
          className="max-md:h-12"
        >
          {t('delete')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

const ACTION = cn(
  'flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-line px-3 text-body-sm font-medium text-fg',
  'transition-[background-color,transform] duration-150 ease-out hover:bg-subtle active:scale-[0.97] motion-reduce:transition-none',
  'focus-visible:shadow-focus focus-visible:outline-none',
);

function OwnerActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  const t = useTranslations('Feed.Collections');
  // The editor lists your posts to pick from: they start loading on touch.
  const editIntent = useMyPostsPrefetch();
  return (
    <div className="flex animate-enter gap-2">
      <button {...editIntent} type="button" className={ACTION} onClick={onEdit}>
        <ShellIcon name="pencil" size={16} />
        {t('edit')}
      </button>
      <button type="button" className={cn(ACTION, 'text-danger-fg')} onClick={onDelete}>
        <ShellIcon name="trash" size={16} />
        {t('delete')}
      </button>
    </div>
  );
}

/** Someone else's collection: ⋯ with Report collection. */
function VisitorActions({ title, onReport }: { title: string; onReport: () => void }) {
  const t = useTranslations('Feed.Collections');
  return (
    <div className="flex animate-enter gap-2">
      <ProfileMenu
        label={t('more', { title })}
        items={[{ id: 'report', label: t('report'), icon: 'alert', isDanger: true }]}
        onSelect={onReport}
        align="start"
        triggerClassName={cn(ACTION, 'w-9 justify-center px-0')}
        sheetTitle={title}
      >
        <ShellIcon name="more" size={16} />
      </ProfileMenu>
    </div>
  );
}

type LiveCollectionPageProps = { personId: string; collectionId: string };

/**
 * A collection with the API: its cover, name and count, then the posts you may see in it in
 * the owner's order (opening each), 30 at a time. Your own adds Edit and Delete. A collection
 * that is gone, or that you may not see, shows "This collection isn't available".
 */
export function LiveCollectionPage({ personId, collectionId }: LiveCollectionPageProps) {
  const t = useTranslations('Feed.Collections');
  const dismissLabel = useTranslations('Feed.ProfileToasts')('dismiss');
  const router = useRouter();
  const query = useCollectionQuery(collectionId);
  const { remove } = useCollectionMutations();
  const [isEditing, setIsEditing] = useState(false);
  const [deleting, setDeleting] = useState<ApiCollection | null>(null);
  const [reporting, setReporting] = useState<ApiCollection | null>(null);
  const queryClient = useQueryClient();
  const deleted = useFeedStore((state) => state.deleted);
  const ownerId = screenId(personId);
  const cachedOwner = useFeedCache((state) => state.people[ownerId]);
  const owner = cachedOwner ?? feedPerson(ownerId);
  const view = query.data?.pages[0]?.collection;
  const posts = useMemo(
    () =>
      (query.data?.pages.flatMap((page) => page.posts) ?? []).filter((post) => !deleted[post.id]),
    [query.data, deleted],
  );
  const backHref = profileHref(ownerId);
  // Gone (removed by a moderator, deleted, or behind a block): every collections row loads
  // again, so the owner's row drops it too.
  const isGone = !view && isApiError(query.error) && query.error.status === 404;
  useEffect(() => {
    if (isGone) void queryClient.invalidateQueries({ queryKey: collectionKeys.lists });
  }, [isGone, queryClient]);

  usePhonePageHeader({
    title: view?.title ?? (query.isPending ? t('loading') : t('unavailableTitle')),
    backHref,
    hasTabBar: true,
  });

  if (query.isPending) {
    return (
      <div className={PROFILE_COLUMN}>
        <span role="status" className="sr-only">
          {t('loading')}
        </span>
        <GridSkeleton />
      </div>
    );
  }
  if (query.isError && !view) {
    return (
      <div className={PROFILE_COLUMN}>
        {isGone ? (
          <ProfileUnavailable title={t('unavailableTitle')} body={t('unavailableBody')} />
        ) : (
          <ProfileError onRetry={() => void query.refetch()} />
        )}
      </div>
    );
  }
  if (!view) return null;

  const confirmDelete = async () => {
    try {
      await remove.mutateAsync(view.id);
      setDeleting(null);
      notify.success({ title: t('toasts.deleted'), dismissLabel });
      router.push(profileHref(ME_ID));
    } catch {
      setDeleting(null);
      notify.error({ title: t('errors.deleteFailed'), dismissLabel });
    }
  };

  return (
    <div className={cn(PROFILE_COLUMN, 'max-md:gap-0 md:gap-6')}>
      <CollectionHeader
        person={view.isMine ? { ...owner, id: ME_ID } : owner}
        collection={toCollection(view)}
        count={view.postCount}
        actions={
          view.isMine ? (
            <OwnerActions onEdit={() => setIsEditing(true)} onDelete={() => setDeleting(view)} />
          ) : (
            <VisitorActions title={view.title} onReport={() => setReporting(view)} />
          )
        }
      />
      {posts.length === 0 ? (
        <ProfileEmpty icon="layers" title={t('emptyTitle')} body={t('emptyBody')} isCompact />
      ) : (
        <PostGrid items={postItems(posts)} label={view.title} />
      )}
      {query.hasNextPage || query.isError ? (
        <GridFooter
          hasMore={query.hasNextPage}
          isLoadingMore={query.isFetchingNextPage}
          isError={query.isError}
          onMore={() => void query.fetchNextPage()}
          onRetry={() => void query.refetch()}
        />
      ) : null}
      {view.isMine ? (
        <>
          <CollectionEditor target={isEditing ? view : null} onClose={() => setIsEditing(false)} />
          <DeleteDialog
            collection={deleting}
            isDeleting={remove.isPending}
            onCancel={() => setDeleting(null)}
            onConfirm={() => void confirmDelete()}
          />
        </>
      ) : (
        <CollectionReportDialog
          collection={reporting}
          ownerName={owner.name}
          onClose={() => setReporting(null)}
        />
      )}
    </div>
  );
}
