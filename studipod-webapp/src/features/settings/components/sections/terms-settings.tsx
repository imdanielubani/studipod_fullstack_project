'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';

import { LegalDocumentContent } from '@/features/legal/components/legal-document';
import { useLegalDocuments } from '@/features/legal/hooks/use-legal';
import { lastUpdatedDay } from '@/features/legal/lib/legal-format';

import { PRIVACY_EMAIL } from '../../lib/sample-settings';
import {
  settingsHref,
  TERMS_DOCUMENTS,
  termsDocumentHref,
  type TermsDocument,
} from '../../lib/sections';
import { useSettingsStore } from '../../lib/settings-store';
import { CookieSettingsDialog } from '../dialogs/cookie-settings-dialog';
import { SettingsCard, useSettingsToast } from '../settings-ui';

/**
 * Terms & privacy (design "Settings — terms & privacy"): each document with when it was last
 * published (from the API), cookie settings, and who to write to about data.
 */
export function TermsSettings() {
  const t = useTranslations('Settings.Terms');
  const toast = useSettingsToast();
  const titleId = useId();
  const analytics = useSettingsStore((state) => state.cookies.analytics);
  const [isCookiesOpen, setIsCookiesOpen] = useState(false);
  const published = useLegalDocuments().data;

  return (
    <div className="flex flex-col gap-4">
      <SettingsCard title={t('title')} subtitle={t('subtitle')} titleId={titleId}>
        <ul aria-labelledby={titleId} className="-mx-2 -my-1 flex enter-stagger flex-col">
          {TERMS_DOCUMENTS.map((document) => {
            const summary = published?.find((item) => item.key === document);
            return (
              <li key={document}>
                <Link
                  href={termsDocumentHref(document)}
                  className="flex items-center gap-3 rounded-lg px-2 py-3 transition-colors duration-150 ease-out hover:bg-canvas focus-visible:shadow-focus focus-visible:outline-none"
                >
                  <ShellIcon name="book" size={18} className="text-icon-strong" />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-body-md font-medium text-fg">
                      {summary?.title ?? t(`documents.${document}`)}
                    </span>
                    {summary ? (
                      <span className="text-body-sm text-fg-secondary">
                        {t('updated', { date: lastUpdatedDay(summary.publishedAt) })}
                      </span>
                    ) : null}
                  </span>
                  <ShellIcon name="chev-right" size={18} className="text-icon" />
                </Link>
              </li>
            );
          })}
        </ul>
      </SettingsCard>

      <SettingsCard>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="text-body-md font-medium text-fg">{t('cookiesTitle')}</p>
            <p className="text-body-sm text-fg-secondary">
              {t('cookiesSummary', { analytics: analytics ? 'on' : 'off' })}
            </p>
          </div>
          <Button
            variant="secondary"
            size="md"
            onClick={() => setIsCookiesOpen(true)}
            aria-haspopup="dialog"
          >
            {t('manage')}
          </Button>
        </div>
      </SettingsCard>

      <p className="text-body-sm text-fg-secondary">
        {t('contactLead')}{' '}
        <a href={`mailto:${PRIVACY_EMAIL}`} className="font-medium text-link hover:underline">
          {PRIVACY_EMAIL}
        </a>
      </p>

      <CookieSettingsDialog
        open={isCookiesOpen}
        onCancel={() => setIsCookiesOpen(false)}
        onSaved={() => {
          setIsCookiesOpen(false);
          toast('settings-cookies', t('Cookies.doneTitle'), t('Cookies.doneBody'));
        }}
      />
    </div>
  );
}

/**
 * One legal document (design "Settings — privacy policy"): breadcrumb, then the published
 * title, when it was last updated, its version and the text.
 */
export function TermsDocumentView({ document }: { document: TermsDocument }) {
  const t = useTranslations('Settings.Terms');
  const tn = useTranslations('Settings.Nav');
  const title = t(`documents.${document}`);

  return (
    <article className="flex animate-enter flex-col gap-4 rounded-2xl border border-line bg-surface p-4 md:gap-5 md:rounded-none md:border-0 md:p-0">
      <nav aria-label={t('breadcrumb')} className="max-md:hidden">
        <ol className="flex flex-wrap items-center gap-1.5 text-body-sm text-fg-secondary">
          <li>
            <Link href={settingsHref('terms')} className="hover:text-fg hover:underline">
              {tn('items.terms')}
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li aria-current="page" className="text-fg">
            {title}
          </li>
        </ol>
      </nav>
      <LegalDocumentContent documentKey={document} fallbackTitle={title} />
    </article>
  );
}
