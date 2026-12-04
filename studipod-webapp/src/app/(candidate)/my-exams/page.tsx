import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { MyExams } from '@/features/examinations/components/my-exams';
import { parseExamsPreview } from '@/features/examinations/lib/sample-exams';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Exams');
  return { title: t('metaTitle') };
}

type MyExamsPageProps = {
  searchParams: Promise<{ preview?: string | string[] }>;
};

export default async function MyExamsPage({ searchParams }: MyExamsPageProps) {
  const preview = parseExamsPreview((await searchParams).preview);
  return (
    <PageTransition>
      {/* Keyed so switching ?preview= starts that state fresh. */}
      <MyExams key={preview} preview={preview} />
    </PageTransition>
  );
}
