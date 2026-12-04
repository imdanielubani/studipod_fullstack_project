import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { ExamDirectory } from '@/features/examinations/components/directory/exam-directory';
import {
  directorySearch,
  parseCategory,
  parseCountry,
  parseDirectoryPreview,
  parseQuery,
} from '@/features/examinations/lib/directory-exams';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('ExamDirectory');
  return { title: t('metaTitle') };
}

type ExamDirectoryPageProps = {
  searchParams: Promise<{
    preview?: string | string[];
    q?: string | string[];
    category?: string | string[];
    country?: string | string[];
  }>;
};

export default async function ExamDirectoryPage({ searchParams }: ExamDirectoryPageProps) {
  const { preview, q, category, country } = await searchParams;
  const state = parseDirectoryPreview(preview);
  const filters = {
    query: parseQuery(q),
    category: parseCategory(category),
    country: parseCountry(country),
  };
  return (
    <PageTransition>
      {/*
        Keyed so a navigation to other filters or another ?preview= starts afresh. Typing and
        choosing filters only replace the URL, which doesn't come back through here.
      */}
      <ExamDirectory
        key={`${state}${directorySearch(filters)}`}
        preview={state}
        initialFilters={filters}
      />
    </PageTransition>
  );
}
