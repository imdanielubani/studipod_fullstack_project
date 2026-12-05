'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import type { SampleGroup } from '../lib/sample-home';
import { CARD, CardEmpty, CardHeader, CardLink } from './home-card';

/** Group avatar fills from the design (an initials palette, like the person avatars). */
const GROUP_TONES: Record<SampleGroup['tone'], string> = {
  blue: 'bg-[#3b82f6]',
  'blue-dark': 'bg-action-primary',
  amber: 'bg-[#d97706]',
  'rose-dark': 'bg-[#e11d48]',
  rose: 'bg-[#f43f5e]',
  green: 'bg-[#16a34a]',
  brand: 'bg-action-primary',
};

type StudyGroupsCardProps = {
  groups: readonly SampleGroup[];
  className?: string;
};

/**
 * Study groups (design "Study groups"): suggested groups with their size. Open groups show
 * a primary Join; private ones a secondary Request. Answering swaps the button for a quiet
 * "Joined" / "Requested" so it can't be sent twice. With no groups for the exam yet, an
 * empty state points to Groups.
 */
export function StudyGroupsCard({ groups, className }: StudyGroupsCardProps) {
  const t = useTranslations('Home.groups');
  const [answered, setAnswered] = useState<ReadonlySet<string>>(() => new Set());

  return (
    <section aria-labelledby="study-groups" className={cn(CARD, className)}>
      <CardHeader
        id="study-groups"
        title={t('title')}
        action={
          groups.length > 0 ? (
            <CardLink href={SHELL_ROUTES.groups}>{t('seeAll')}</CardLink>
          ) : undefined
        }
      />
      {groups.length === 0 ? (
        <CardEmpty
          icon="groups"
          title={t('emptyTitle')}
          body={t('emptyBody')}
          action={{ href: SHELL_ROUTES.groups, label: t('browse') }}
          className="flex-1 justify-center"
        />
      ) : (
        <ul className="flex flex-1 flex-col justify-between divide-y divide-line">
          {groups.map((group) => (
            <GroupRow
              key={group.id}
              group={group}
              isAnswered={answered.has(group.id)}
              onAnswer={() => setAnswered((ids) => new Set(ids).add(group.id))}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

type GroupRowProps = {
  group: SampleGroup;
  isAnswered: boolean;
  onAnswer: () => void;
};

function GroupRow({ group, isAnswered, onAnswer }: GroupRowProps) {
  const t = useTranslations('Home.groups');
  const isOpen = group.access === 'open';
  const answeredLabel = isOpen ? t('joined') : t('requested');

  return (
    <li className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      <span
        aria-hidden
        className={cn(
          'grid size-10 shrink-0 place-items-center rounded-lg text-h4 font-medium text-on-brand',
          GROUP_TONES[group.tone],
        )}
      >
        {group.initials}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="truncate text-body-md font-medium text-fg">{group.name}</p>
        <p className="text-caption text-fg-secondary">{t('members', { count: group.members })}</p>
      </div>
      {/* One button element in every state, so keyboard focus stays put after answering. */}
      <button
        type="button"
        aria-disabled={isAnswered || undefined}
        aria-label={
          isAnswered
            ? `${answeredLabel}: ${group.name}`
            : t(isOpen ? 'joinLabel' : 'requestLabel', { name: group.name })
        }
        onClick={isAnswered ? undefined : onAnswer}
        className={cn(
          buttonVariants({ variant: isOpen && !isAnswered ? 'primary' : 'secondary', size: 'sm' }),
          isAnswered &&
            'animate-fade-in cursor-default border-0 bg-action-disabled text-fg-disabled shadow-none hover:bg-action-disabled',
        )}
      >
        {isAnswered ? <ShellIcon name="check" size={16} /> : null}
        {isAnswered ? answeredLabel : t(isOpen ? 'join' : 'request')}
      </button>
    </li>
  );
}
