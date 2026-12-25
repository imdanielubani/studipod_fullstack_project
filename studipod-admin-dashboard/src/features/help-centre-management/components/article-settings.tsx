'use client';

import { Trash2, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import {
  SelectField,
  SwitchField,
} from '@/features/examination-management/components/shared/controls';
import { ConfirmDialog } from '@/features/examination-management/components/shared/dialogs';

import { HELP_LIMITS, type HelpArticleDetail } from '../api/contract';
import { useDeleteArticle, useHelpOverview, useUpdateArticle } from '../api/queries';
import { HELP_HREF, ICON_BUTTON, notifyHelpFailure } from './help-ui';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Settings that apply at once (they aren't part of the draft): topic, address, listed on
 * the Help page and up to three related articles; and deleting the article.
 */
export function ArticleSettings({
  detail,
  canManage,
}: {
  detail: HelpArticleDetail;
  canManage: boolean;
}) {
  const router = useRouter();
  const overview = useHelpOverview();
  const update = useUpdateArticle();
  const remove = useDeleteArticle();
  const [slug, setSlug] = useState(detail.slug);
  const [isDeleting, setIsDeleting] = useState(false);
  const [adding, setAdding] = useState('');
  const topics = overview.data?.topics ?? [];
  const others = topics
    .flatMap((topic) => topic.articles)
    .filter((article) => article.id !== detail.id && !detail.related.includes(article.slug));
  const titleOf = (value: string) =>
    topics.flatMap((topic) => topic.articles).find((article) => article.slug === value)?.title ??
    value;
  const slugError = SLUG.test(slug)
    ? null
    : 'Use lowercase letters, numbers and single hyphens, for example "leave-a-group".';

  const change = (changes: Parameters<typeof update.mutate>[0]['changes'], done: string) =>
    update.mutate(
      { id: detail.id, changes },
      {
        onSuccess: () => notify.success({ title: done }),
        onError: (error) => notifyHelpFailure('We couldn’t change the article', error),
      },
    );

  return (
    <section
      aria-labelledby="article-settings"
      className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 shadow-elevation-sm md:p-6"
    >
      <div className="flex flex-col gap-0.5">
        <h2 id="article-settings" className="text-h4 font-semibold text-fg">
          Settings
        </h2>
        <p className="text-body-sm text-fg-secondary">These apply as soon as you change them.</p>
      </div>
      <SelectField
        label="Topic"
        value={detail.topicId}
        disabled={!canManage || update.isPending}
        options={topics.map((topic) => ({ value: topic.id, label: topic.title }))}
        onChange={(topicId) => change({ topicId }, 'Moved to the end of the topic')}
      />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <TextField
          label="Address"
          value={slug}
          readOnly={!canManage}
          maxLength={80}
          error={slug !== detail.slug ? slugError : undefined}
          helper={slug === detail.slug ? `/help/articles/${detail.slug}` : undefined}
          onChange={(event) => setSlug(event.target.value.trim().toLowerCase())}
        />
        {canManage && slug !== detail.slug ? (
          <Button
            variant="secondary"
            className="sm:mt-7"
            disabled={slugError !== null}
            isLoading={update.isPending}
            loadingLabel="Saving…"
            onClick={() => change({ slug }, 'Address changed. Old links stop working.')}
          >
            Save address
          </Button>
        ) : null}
      </div>
      <SwitchField
        label="Listed on the Help page"
        description="When off, candidates find it by search and links only."
        checked={detail.isListed}
        disabled={!canManage || update.isPending}
        onChange={(isListed) =>
          change({ isListed }, isListed ? 'Listed on the Help page' : 'Found by search only')
        }
      />
      <div className="flex flex-col gap-2">
        <p className="text-body-md font-medium text-fg">Related articles</p>
        {detail.related.length === 0 ? (
          <p className="text-body-sm text-fg-secondary">None yet.</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {detail.related.map((related) => (
              <li key={related} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 text-body-sm text-fg">{titleOf(related)}</span>
                {canManage ? (
                  <button
                    type="button"
                    className={ICON_BUTTON}
                    aria-label={`Remove ${titleOf(related)}`}
                    disabled={update.isPending}
                    onClick={() =>
                      change(
                        { related: detail.related.filter((value) => value !== related) },
                        'Related article removed',
                      )
                    }
                  >
                    <X aria-hidden className="size-4" />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {canManage && detail.related.length < HELP_LIMITS.relatedMax ? (
          <SelectField
            label="Add a related article"
            value={adding}
            placeholder="Choose an article"
            options={others.map((article) => ({ value: article.slug, label: article.title }))}
            disabled={update.isPending}
            onChange={(value) => {
              setAdding('');
              change({ related: [...detail.related, value] }, 'Related article added');
            }}
          />
        ) : null}
      </div>
      {canManage ? (
        <div className="border-t border-line pt-4">
          <Button variant="secondary" onClick={() => setIsDeleting(true)}>
            <Trash2 aria-hidden className="size-4" />
            Delete article
          </Button>
        </div>
      ) : null}
      <ConfirmDialog
        open={isDeleting}
        onClose={() => setIsDeleting(false)}
        onConfirm={() =>
          remove.mutate(detail.id, {
            onSuccess: () => {
              notify.success({ title: `${detail.draft.title} deleted` });
              router.push(HELP_HREF);
            },
            onError: (error) => {
              setIsDeleting(false);
              notifyHelpFailure('We couldn’t delete the article', error);
            },
          })
        }
        isPending={remove.isPending}
        icon={Trash2}
        tone="danger"
        isDestructive
        title={`Delete ${detail.draft.title}?`}
        description="Candidates stop seeing it at once, and its history is deleted too. This can’t be undone."
        confirmLabel="Delete article"
        pendingLabel="Deleting…"
      />
    </section>
  );
}
