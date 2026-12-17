import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import {
  parseSuggestedPreview,
  parseSuggestionFilter,
} from '@/features/feed/components/people/people-logic';
import { SuggestedForYou } from '@/features/feed/components/people/suggested-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Feed.Suggested');
  return { title: t('metaTitle') };
}

type SuggestedPageProps = {
  searchParams: Promise<{ preview?: string | string[]; from?: string | string[] }>;
};

/** Suggested for you: `?from=partners|everyone`, `?preview=loading|empty|error|edit`. */
export default async function SuggestedPage({ searchParams }: SuggestedPageProps) {
  const params = await searchParams;
  const preview = parseSuggestedPreview(params.preview);
  const filter = parseSuggestionFilter(params.from);
  return (
    <PageTransition>
      {/* Keyed so switching ?preview= starts that state fresh. */}
      <SuggestedForYou key={preview} preview={preview} filter={filter} />
    </PageTransition>
  );
}
