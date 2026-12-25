'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { Route } from 'next';
import { useTranslations } from 'next-intl';

import { buttonVariants } from '@/components/ui/button';
import { ROUTES, legalHref } from '@/constants/routes';

import { LEGAL_DOCUMENTS, type LegalDocumentKey } from '../api';
import { useLegalDocuments } from '../hooks/use-legal';
import { LegalDocumentContent } from './legal-document';

const PRIVACY_EMAIL = 'privacy@studipod.com';

/**
 * `/legal/<key>`: a legal document anyone can read, signed in or not (linked from sign-up
 * and the authentication pages). The other documents are listed underneath.
 */
export function PublicLegalPage({
  documentKey,
  fallbackTitle,
}: {
  documentKey: LegalDocumentKey;
  fallbackTitle: string;
}) {
  const t = useTranslations('Legal');
  const documents = useLegalDocuments().data;
  const others = LEGAL_DOCUMENTS.filter((key) => key !== documentKey)
    .map((key) => documents?.find((document) => document.key === key))
    .filter((document) => document !== undefined);

  return (
    <div className="min-h-dvh bg-subtle pb-[env(safe-area-inset-bottom)]">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-4">
          <Link
            href={ROUTES.splash as Route}
            aria-label={t('home')}
            className="rounded focus-visible:shadow-focus focus-visible:outline-none"
          >
            <Image
              src="/images/studipod-logo.png"
              alt={t('logoAlt')}
              width={112}
              height={20}
              unoptimized
              className="h-auto w-[112px]"
            />
          </Link>
          <nav className="flex items-center gap-2">
            <Link
              href={ROUTES.login}
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              {t('logIn')}
            </Link>
            <Link href={ROUTES.signUp} className={buttonVariants({ size: 'sm' })}>
              {t('signUp')}
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-5 py-6 md:py-10">
        <article className="flex animate-enter flex-col gap-4 rounded-2xl border border-line bg-surface p-5 md:gap-5 md:p-8">
          <LegalDocumentContent documentKey={documentKey} fallbackTitle={fallbackTitle} as="h1" />
        </article>
        {others.length > 0 ? (
          <nav aria-labelledby="legal-other-documents" className="flex flex-col gap-2">
            <h2 id="legal-other-documents" className="text-body-sm font-semibold text-fg-secondary">
              {t('otherDocuments')}
            </h2>
            <ul className="flex flex-wrap gap-x-4 gap-y-2">
              {others.map((document) => (
                <li key={document.key}>
                  <Link
                    href={legalHref(document.key)}
                    className="text-body-sm font-medium text-link hover:underline"
                  >
                    {document.title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        <p className="text-body-sm text-fg-secondary">
          {t('contactLead')}{' '}
          <a href={`mailto:${PRIVACY_EMAIL}`} className="font-medium text-link hover:underline">
            {PRIVACY_EMAIL}
          </a>
        </p>
      </main>
    </div>
  );
}
