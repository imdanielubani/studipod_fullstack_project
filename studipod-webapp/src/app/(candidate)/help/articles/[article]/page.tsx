import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { HelpArticleView } from '@/features/settings/components/help/help-views';
import { HELP_SLUG } from '@/features/help/lib/help-format';

type ArticlePageProps = { params: Promise<{ article: string }> };

// Articles are published from the admin console, so the page reads its text in the browser.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Help');
  return { title: t('metaTitle') };
}

export default async function ArticlePage({ params }: ArticlePageProps) {
  const { article } = await params;
  if (!HELP_SLUG.test(article)) notFound();
  return (
    <PageTransition>
      {/* Keyed so "Was this helpful?" starts afresh on each article. */}
      <HelpArticleView key={article} slug={article} />
    </PageTransition>
  );
}
