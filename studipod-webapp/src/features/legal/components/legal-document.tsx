'use client';

import { useTranslations } from 'next-intl';

import { Alert, AlertAction } from '@/components/ui/alert';
import { ApiError } from '@/lib/api/api-error';

import type { LegalDocumentKey } from '../api';
import { useLegalDocument } from '../hooks/use-legal';
import { lastUpdatedDay } from '../lib/legal-format';
import { LegalMarkdown } from './legal-markdown';

type Heading = 'h1' | 'h2';

/**
 * A published legal document: its title, when it was last updated and its version, then the
 * text. Used in Settings › Terms & privacy and on the public `/legal/<key>` pages. While
 * loading it keeps the title's place; when loading fails it says so with Try again.
 */
export function LegalDocumentContent({
  documentKey,
  fallbackTitle,
  as: HeadingTag = 'h2',
}: {
  documentKey: LegalDocumentKey;
  /** Shown while the document loads (the name the menus use). */
  fallbackTitle: string;
  as?: Heading;
}) {
  const t = useTranslations('Legal');
  const query = useLegalDocument(documentKey);
  const document = query.data;
  const isMissing = query.error instanceof ApiError && query.error.status === 404;

  return (
    <>
      <header className="flex flex-col gap-1">
        <HeadingTag className="text-h2 font-semibold text-fg">
          {document?.title ?? fallbackTitle}
        </HeadingTag>
        {document ? (
          <p className="text-body-sm text-fg-secondary">
            {t('updated', {
              date: lastUpdatedDay(document.publishedAt),
              version: document.version,
            })}
          </p>
        ) : null}
      </header>
      {document ? (
        <LegalMarkdown source={document.body} className="animate-enter" />
      ) : query.isError ? (
        <Alert
          tone={isMissing ? 'info' : 'danger'}
          title={isMissing ? t('notFoundTitle') : t('loadFailedTitle')}
          actions={
            isMissing ? undefined : (
              <AlertAction icon="refresh" onClick={() => void query.refetch()}>
                {t('retry')}
              </AlertAction>
            )
          }
        >
          {isMissing ? t('notFoundBody') : t('loadFailedBody')}
        </Alert>
      ) : (
        <div role="status" aria-live="polite" className="flex flex-col gap-3">
          <span className="sr-only">{t('loading')}</span>
          {[0, 1, 2].map((line) => (
            <span key={line} aria-hidden className="h-4 rounded bg-canvas last:w-2/3" />
          ))}
        </div>
      )}
    </>
  );
}
