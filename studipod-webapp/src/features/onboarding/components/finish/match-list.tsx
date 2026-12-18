'use client';

import { useTranslations } from 'next-intl';

import type { PartnerMatch } from '../../api';
import { sharedExamsLine } from '@/features/matching/lib/shared-exams';

import { PhotoCircle } from '../photo-circle';
import { AVATAR_COLOURS, initialsOf } from './finish-data';

/** "Also preparing for Final FRCA and Primary FRCA" (", … and 2 more" beyond two). */
function SharedExams({ match }: { match: PartnerMatch }) {
  const t = useTranslations('Onboarding.Finish.AllSet');
  const line = sharedExamsLine(match.sharedExams.map((exam) => exam.name));
  if (!line) return null;
  return <span className="text-caption text-fg-secondary">{t(line.key, line.values)}</span>;
}

/**
 * Suggested partners (design 10 · All set): one bordered card, a row per partner with their
 * photo (or initials), name, "profession · city · availability" and the match pill. Someone on a
 * related exam (same category) has a blue line naming it. The rows rise in one after another.
 */
export function MatchList({ matches }: { matches: readonly PartnerMatch[] }) {
  const t = useTranslations('Onboarding.Finish.AllSet');

  return (
    <ul
      aria-label={t('matchesLabel')}
      className="flex w-full enter-stagger flex-col overflow-hidden rounded-xl border border-line bg-surface text-left"
    >
      {matches.map((match, index) => (
        <li
          key={match.id}
          className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0"
        >
          <PhotoCircle
            photoUrl={match.photoUrl}
            className="grid size-9 shrink-0 place-items-center rounded-full text-caption font-medium text-on-brand"
            style={{ backgroundColor: AVATAR_COLOURS[index % AVATAR_COLOURS.length] }}
          >
            {initialsOf(match.displayName)}
          </PhotoCircle>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-body-sm font-medium text-fg">{match.displayName}</span>
            <span className="text-caption text-fg-secondary">
              {[match.profession, match.city, match.availability].filter(Boolean).join(' · ')}
            </span>
            {match.matchKind === 'exact' ? <SharedExams match={match} /> : null}
            {match.matchKind === 'category' && match.examName ? (
              <span className="mt-1 self-start rounded-full bg-info-bg px-2 py-0.5 text-caption font-medium text-info-fg">
                {match.categoryName
                  ? t('relatedCategory', { exam: match.examName, category: match.categoryName })
                  : t('related', { exam: match.examName })}
              </span>
            ) : null}
          </span>
          <span className="shrink-0 rounded-full bg-success-bg px-2 py-0.5 text-caption font-medium whitespace-nowrap text-success-fg">
            {t('matchPercent', { percent: match.matchPercent })}
          </span>
        </li>
      ))}
    </ul>
  );
}
