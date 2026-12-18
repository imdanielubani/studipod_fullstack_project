'use client';

import { useTranslations } from 'next-intl';

import { newSessionHref } from '@/features/app-shell/lib/navigation';

import { feedPerson, ME_ID } from '../../lib/sample-feed';
import type { FeedPerson } from '../../lib/types';
import type { AboutContent } from './profile-about';
import { firstNameOf, placeOf, profileDetails } from './profile-data';

/** "October 2026", from an ISO day. */
export function monthYear(isoDay: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${isoDay}T00:00:00Z`));
}

/**
 * The first of their subjects you also work on (yours or one of your weak areas), for the
 * "Same subject: Physics" line under a partner's "You and Chidi".
 */
function sharedSubjectRow(
  subjects: readonly string[],
  line: (subject: string) => string,
): { icon: 'book'; line: string }[] {
  const mine = profileDetails(feedPerson(ME_ID));
  const shared = subjects.find(
    (subject) => mine.subjects.includes(subject) || mine.weakAreas.includes(subject),
  );
  return shared ? [{ icon: 'book', line: line(shared) }] : [];
}

/** Someone else's About tab: their exam, subjects, weak areas, details and how you're linked. */
export function usePersonAbout(person: FeedPerson): AboutContent {
  const t = useTranslations('Feed.PersonProfile.about');
  const details = profileDetails(person);
  const firstName = firstNameOf(person);

  // Only study partners get "You and Chidi" (design "Profile, about").
  const relation: AboutContent['relation'] =
    person.relationship === 'partner'
      ? {
          title: t('youAnd', { firstName }),
          rows: [
            { icon: 'users', line: t('partnersSince', { date: monthYear(person.joined) }) },
            ...sharedSubjectRow(details.subjects, (subject) => t('sameSubject', { subject })),
          ],
          scheduleHref: newSessionHref(person.id),
        }
      : undefined;

  return {
    exam: { name: person.exam, sitting: details.sitting },
    subjects: details.subjects,
    weakAreas: details.weakAreas,
    details: [
      { id: 'category', label: t('category'), value: details.category },
      { id: 'profession', label: t('profession'), value: person.profession },
      { id: 'education', label: t('education'), value: details.education },
      { id: 'language', label: t('language'), value: details.language },
      {
        id: 'session',
        label: t('sessionLength'),
        value: t('sessionMinutes', { minutes: details.sessionMinutes }),
      },
      {
        id: 'level',
        label: t('partnerLevel'),
        value: t(`partnerLevels.${details.partnerLevel}`),
      },
      { id: 'location', label: t('location'), value: placeOf(person) },
      { id: 'joined', label: t('joined'), value: monthYear(person.joined) },
    ],
    relation,
  };
}
