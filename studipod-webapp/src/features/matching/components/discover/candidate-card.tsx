'use client';

import {
  useCandidateProfilePrefetch,
  useSuggestableTimesPrefetch,
} from '../../hooks/use-partners-prefetch';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { PresenceStatusText } from '@/lib/presence/presence-status-text';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import type { CandidateCard as CandidateCardData } from '../../api/contract';
import { gmtLabel, toneFor } from '../../lib/discover-filters';
import { partnerPresence } from '../../lib/partner-presence';
import { CARD, PersonAvatar, Pill } from '../partner-bits';

type CandidateCardProps = {
  candidate: CandidateCardData;
  /**
   * For a related match, which of your exams it is related to ("Related to your Final
   * FRCA"); null hides it. Shared exams are named by the first reason ("Also preparing for
   * Final FRCA and Primary FRCA"), so they get no line of their own.
   */
  examName: string | null;
  /** Unverified email: Connect shows but can't be used (design "email not verified"). */
  isConnectDisabled: boolean;
  onOpenProfile: () => void;
  onConnect: () => void;
  /** They already asked you: the button opens Requests instead. */
  onRespond: () => void;
};

/**
 * One candidate (design "Partner card"): avatar with the status dot, name, profession, city
 * and timezone, the match pill and their status ("Online", "Last seen 2 hours ago" or
 * "Offline"; nothing when they or you hide it), "Related exam" for someone on another exam in
 * the same category), which of your exams a related match is related to, why you match
 * (ticks, the shared exams first) and their usual times (clock), then Connect.
 *
 * The whole card opens the profile popup: the name's button is stretched over the card (its
 * ::after covers it), so a click or tap anywhere, or Enter or Space on the name, opens it,
 * with one control for screen readers and no nested buttons. Connect (or Reply) sits above
 * that layer and keeps its own action. The card lifts on hover and shows the focus ring while
 * the name has keyboard focus.
 */
export function CandidateCard({
  candidate,
  examName,
  isConnectDisabled,
  onOpenProfile,
  onConnect,
  onRespond,
}: CandidateCardProps) {
  const t = useTranslations('Partners.card');
  const nameId = useId();
  const relation = candidate.relation;
  const isDone = relation === 'requested' || relation === 'connected';
  const isRelated = candidate.matchKind === 'category';
  const presence = partnerPresence(candidate);
  // Their profile and your times to suggest start loading when the card or Connect is touched.
  const profileIntent = useCandidateProfilePrefetch(candidate.id);
  const connectIntent = useSuggestableTimesPrefetch(candidate.id);

  return (
    <li
      aria-labelledby={nameId}
      data-candidate={candidate.id}
      className={cn(
        CARD,
        'relative flex cursor-pointer flex-col gap-3 p-4',
        'transition-[border-color,box-shadow,transform] duration-200 ease-out hover:border-line-strong hover:shadow-elevation-sm motion-safe:hover:-translate-y-0.5',
        'has-[[data-candidate-profile]:focus-visible]:border-focus has-[[data-candidate-profile]:focus-visible]:shadow-focus',
      )}
    >
      <div className="flex items-start gap-3">
        <PersonAvatar
          initials={candidate.initials}
          tone={toneFor(candidate.id)}
          photoUrl={candidate.photoUrl}
          size={44}
          status={presence}
        />
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 id={nameId} className="text-body-md font-medium text-fg">
            <button
              {...profileIntent}
              type="button"
              onClick={onOpenProfile}
              aria-label={t('profileLabel', { name: candidate.name })}
              data-candidate-profile={candidate.id}
              className="cursor-pointer rounded-sm text-left underline-offset-4 after:absolute after:inset-0 after:rounded-2xl after:content-[''] hover:underline focus-visible:outline-none"
            >
              {candidate.name}
            </button>
          </h3>
          <p className="text-caption text-fg-secondary">
            {candidate.gmtOffset === null
              ? t('detailsNoTimezone', { profession: candidate.profession, city: candidate.city })
              : t('details', {
                  profession: candidate.profession,
                  city: candidate.city,
                  gmt: gmtLabel(candidate.gmtOffset),
                })}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Pill tone="success">{t('match', { percent: candidate.match })}</Pill>
        {isRelated ? (
          <Pill tone="info" className="animate-fade-in">
            {t('related')}
          </Pill>
        ) : null}
        <PresenceStatusText status={presence} name={candidate.name} />
      </div>

      {isRelated && examName ? (
        <p className="flex animate-fade-in items-center gap-1.5 text-caption font-medium text-fg">
          <ShellIcon name="book" size={14} className="shrink-0 text-icon-brand" />
          {t('examRelated', { exam: examName })}
        </p>
      ) : null}

      <ul className="flex flex-1 flex-col gap-1.5">
        {candidate.reasons.map((reason) => (
          <li
            key={reason.text}
            className={cn(
              'flex items-start gap-2 text-caption text-fg-secondary',
              reason.kind === 'time' && 'mt-1',
            )}
          >
            <ShellIcon
              name={reason.kind === 'time' ? 'clock' : 'check'}
              size={14}
              className={cn(
                'mt-0.5 shrink-0',
                reason.kind === 'time' ? 'text-icon' : 'text-icon-success',
              )}
            />
            {reason.text}
          </li>
        ))}
      </ul>

      {isDone ? (
        // Stays focusable (aria-disabled) so focus has somewhere to land after the popup.
        <button
          type="button"
          aria-disabled
          data-candidate-connect={candidate.id}
          className={cn(
            buttonVariants({ variant: 'secondary', size: 'sm' }),
            'relative z-10 h-11 animate-fade-in cursor-default border-0 bg-success-bg text-success-fg hover:bg-success-bg md:h-9',
          )}
        >
          <ShellIcon name="check" size={16} />
          {relation === 'connected' ? t('connected') : t('requested')}
        </button>
      ) : relation === 'received' ? (
        <button
          type="button"
          onClick={onRespond}
          aria-label={t('respondLabel', { name: candidate.name })}
          data-candidate-connect={candidate.id}
          className={cn(
            buttonVariants({ variant: 'secondary', size: 'sm' }),
            'relative z-10 h-11 md:h-9',
          )}
        >
          <ShellIcon name="message" size={16} />
          {t('respond')}
        </button>
      ) : (
        <button
          {...(isConnectDisabled ? {} : connectIntent)}
          type="button"
          onClick={isConnectDisabled ? undefined : onConnect}
          aria-disabled={isConnectDisabled || undefined}
          aria-label={t('connectLabel', { name: candidate.name })}
          data-candidate-connect={candidate.id}
          className={cn(
            buttonVariants({ variant: 'secondary', size: 'sm' }),
            'relative z-10 h-11 md:h-9',
            isConnectDisabled &&
              'cursor-not-allowed border-0 bg-action-disabled text-fg-disabled hover:bg-action-disabled',
          )}
        >
          <ShellIcon name="plus" size={16} />
          {t('connect')}
        </button>
      )}
    </li>
  );
}
