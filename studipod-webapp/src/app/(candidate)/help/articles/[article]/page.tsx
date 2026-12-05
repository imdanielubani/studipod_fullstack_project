import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { HelpArticleView } from '@/features/settings/components/help/help-views';
import { isHelpArticle } from '@/features/settings/lib/help-articles';

type ArticlePageProps = { params: Promise<{ article: string }> };

export async function generateMetadata({ params }: ArticlePageProps): Promise<Metadata> {
  const { article } = await params;
  if (!isHelpArticle(article)) return {};
  const t = await getTranslations('Help.articles');
  return { title: t(`${article}.title`) };
}

export default async function ArticlePage({ params }: ArticlePageProps) {
  const { article } = await params;
  if (!isHelpArticle(article)) notFound();
  return (
    <PageTransition>
      {/* Keyed so "Was this helpful?" starts afresh on each article. */}
      <HelpArticleView key={article} article={article} />
    </PageTransition>
  );
}
