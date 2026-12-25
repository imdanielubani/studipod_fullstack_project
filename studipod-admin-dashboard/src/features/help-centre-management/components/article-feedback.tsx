'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Pagination } from '@/features/examination-management/components/shared/data-list';

import { useHelpFeedback } from '../api/queries';
import { feedbackLine, formatDayTime } from '../lib/format';
import { Placeholder } from './help-ui';

function Count({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-lg border border-line px-3 py-2">
      <span className="text-body-sm text-fg-secondary">{label}</span>
      <span className="text-h4 font-semibold text-fg">{value}</span>
    </div>
  );
}

/**
 * What candidates answered to "Was this helpful?" under this article: the counts and the
 * comments left with a "No", newest first.
 */
export function ArticleFeedback({ articleId }: { articleId: string }) {
  const [page, setPage] = useState(1);
  const query = useHelpFeedback(articleId, page);
  const data = query.data;
  const pageCount = data
    ? Math.max(1, Math.ceil(data.comments.total / data.comments.pageSize))
    : 1;

  return (
    <section
      aria-labelledby="article-feedback"
      aria-busy={query.isFetching}
      className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 shadow-elevation-sm md:p-6"
    >
      <div className="flex flex-col gap-0.5">
        <h2 id="article-feedback" className="text-h4 font-semibold text-fg">
          Was this helpful?
        </h2>
        <p className="text-body-sm text-fg-secondary">
          {data ? feedbackLine(data) : 'What candidates answered under this article.'}
        </p>
      </div>
      {query.isError && !data ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-body-sm text-fg-secondary">We couldn’t load the answers.</p>
          <Button
            variant="secondary"
            onClick={() => void query.refetch()}
            isLoading={query.isFetching}
          >
            Try again
          </Button>
        </div>
      ) : !data ? (
        <div className="flex flex-col gap-3">
          <span className="sr-only">Loading the answers…</span>
          <Placeholder className="h-14 w-full" />
          <Placeholder className="h-10 w-full" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <Count label="Yes" value={String(data.helpful)} />
            <Count label="No" value={String(data.notHelpful)} />
            <Count
              label="Helpful"
              value={data.helpfulPercent === null ? '–' : `${data.helpfulPercent}%`}
            />
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="text-body-md font-semibold text-fg">Comments</h3>
            {data.comments.items.length === 0 ? (
              <p className="text-body-sm text-fg-secondary">
                No comments yet. Candidates can add one when they answer No.
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
                {data.comments.items.map((item) => (
                  <li key={item.id} className="flex flex-col gap-1 px-3 py-3">
                    <p className="text-body-md whitespace-pre-line text-fg">{item.comment}</p>
                    <p className="text-body-sm text-fg-secondary">
                      {item.author} · {formatDayTime(item.answeredAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            {pageCount > 1 ? (
              <Pagination
                page={Math.min(page, pageCount)}
                pageCount={pageCount}
                onChange={setPage}
                summary={`${data.comments.total} comments`}
                className="max-md:flex-col max-md:items-start"
              />
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}
