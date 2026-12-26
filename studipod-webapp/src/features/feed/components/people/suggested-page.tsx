'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { PageIntro } from '@/components/layout/page-intro';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';

import { FEED_ROUTES } from '../../lib/feed-routes';
import { SuggestionCard, SuggestionRow } from './follow-button';
import { type Suggestions, type SuggestionSource } from './people-logic';
import { OVERLINE, SuggestedEmpty, SuggestedError, SuggestedSkeleton } from './suggested-states';
import { useLiveSuggestions } from './use-live-people';

type ViewState = 'ready' | 'loading' | 'error' | 'empty';

/**
 * Suggested for you (design 20B · Feed, section 9): everyone matched to your exams, from
 * your study partners' circles and from all of StudiPod, each with Follow (a study partner
 * request). Cards on tablet and desktop, rows on phones.
 */
export function SuggestedForYou() {
  const t = useTranslations('Feed.Suggested');
  usePhonePageHeader({ title: t('title'), backHref: FEED_ROUTES.feed, hasTabBar: true });
  const router = useRouter();
  const live = useLiveSuggestions(true);
  const suggestions = live.suggestions;
  const state: ViewState = live.isError ? 'error' : live.isLoading ? 'loading' : 'ready';
  // Your exams live in My exams.
  const editExams = () => router.push(SHELL_ROUTES.myExams);

  const total = suggestions.partners.length + suggestions.everyone.length;
  const shown: ViewState = state === 'ready' && total === 0 ? 'empty' : state;
  // The API doesn't say who comes from your partners' circles: one list, no group chips.
  const sources = ['everyone'] as const;

  return (
    // Tablets: start higher, where the design puts Back to the Feed.
    <div className="flex flex-col gap-5 pb-8 md:-mt-4 lg:mt-0">
      <PageIntro
        title={t('title')}
        description={t('subtitle')}
        icon="users"
        eyebrow={
          <Link
            href={FEED_ROUTES.feed}
            className="flex items-center gap-1.5 rounded-sm text-[13px] leading-[18px] font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            <ShellIcon name="chev-left" size={16} />
            {t('back')}
          </Link>
        }
      />

      {shown === 'loading' ? <SuggestedSkeleton sources={sources} /> : null}
      {shown === 'error' ? <SuggestedError onRetry={live.retry} /> : null}
      {shown === 'empty' ? <SuggestedEmpty onEditExams={editExams} /> : null}
      {shown === 'ready' ? <SuggestionGroups sources={sources} suggestions={suggestions} /> : null}
    </div>
  );
}

type SuggestionGroupsProps = { sources: readonly SuggestionSource[]; suggestions: Suggestions };

function SuggestionGroups({ sources, suggestions }: SuggestionGroupsProps) {
  const t = useTranslations('Feed.Suggested');
  return (
    <div className="flex flex-col gap-5">
      {sources
        .filter((source) => suggestions[source].length > 0)
        .map((source) => (
          <section
            key={source}
            aria-labelledby={`suggested-${source}`}
            className="flex flex-col gap-3"
          >
            <h2 id={`suggested-${source}`} className={OVERLINE}>
              {t(`groups.${source}`)}
            </h2>
            <ul className="flex enter-stagger flex-col gap-4 md:grid md:grid-cols-3 md:gap-4 xl:grid-cols-[repeat(auto-fill,minmax(160px,1fr))]">
              {suggestions[source].map((person) => (
                <li key={person.id}>
                  <SuggestionRow person={person} className="md:hidden" />
                  <SuggestionCard person={person} isGrid className="hidden h-full md:flex" />
                </li>
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}
