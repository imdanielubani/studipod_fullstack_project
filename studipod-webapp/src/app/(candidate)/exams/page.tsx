import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { ExamDirectory } from '@/features/examinations/components/directory/exam-directory';
import { parseParam, parseQuery } from '@/features/examinations/lib/directory-filters';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('ExamDirectory');
  return { title: t('metaTitle') };
}

type ExamDirectoryPageProps = {
  searchParams: Promise<{
    q?: string | string[];
    category?: string | string[];
    country?: string | string[];
  }>;
};

export default async function ExamDirectoryPage({ searchParams }: ExamDirectoryPageProps) {
  const { q, category, country } = await searchParams;
  const params = {
    query: parseQuery(q),
    category: parseParam(category),
    country: parseParam(country),
  };
  return (
    <PageTransition>
      {/*
        Keyed so a navigation to other filters starts afresh. Typing and choosing filters
        only replace the URL, which doesn't come back through here.
      */}
      <ExamDirectory
        key={`${params.query}|${params.category ?? ''}|${params.country ?? ''}`}
        params={params}
      />
    </PageTransition>
  );
}
