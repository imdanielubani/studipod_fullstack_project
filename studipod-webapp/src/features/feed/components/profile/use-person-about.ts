'use client';

import { useTranslations } from 'next-intl';

import { useFeedStore } from '../../lib/feed-store';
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

/** Someone else's About tab: their exam, subjects, weak areas, details and how you're linked. */
export function usePersonAbout(person: FeedPerson): AboutContent {
  const t = useTranslations('Feed.PersonProfile.about');
  const isRequested = useFeedStore((state) => !!state.requested[person.id]);
  const details = profileDetails(person);
  const firstName = firstNameOf(person);

  const relation: AboutContent['relation'] =
    person.relationship === 'partner'
      ? { icon: 'users', line: t('partnersSince', { date: monthYear(person.joined) }), title: '' }
      : isRequested
        ? { icon: 'clock', line: t('requestPending', { firstName }), title: '' }
        : { icon: 'user', line: t('notPartners'), title: '' };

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
    relation: { ...relation, title: t('youAnd', { firstName }) },
  };
}
