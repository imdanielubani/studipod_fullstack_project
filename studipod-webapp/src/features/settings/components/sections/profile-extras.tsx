'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, type FormEvent, type ReactNode } from 'react';

import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import { settingsHref } from '../../lib/sections';
import { Hint, SettingsCard } from '../settings-ui';

const LINK =
  'rounded-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none';

/** "View my profile" beside the Profile heading: opens your profile as others see it. */
export function ViewProfileLink() {
  const t = useTranslations('Settings.Profile');
  return (
    <Link
      href={SHELL_ROUTES.profile}
      className={cn('flex shrink-0 items-center gap-1 self-center text-caption', LINK)}
    >
      {t('viewProfile')}
      <ShellIcon name="chev-right" size={16} />
    </Link>
  );
}

/**
 * A value shown but not edited here (design "Field/Name", "Field/Place"). `muted` is the grey
 * box of a value that comes from another setting.
 */
function ReadOnlyField({
  label,
  value,
  muted = false,
  children,
}: {
  label: string;
  value: string;
  muted?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const hintId = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-body-md font-medium text-fg">
        {label}
      </label>
      <input
        id={id}
        readOnly
        value={value}
        aria-describedby={hintId}
        className={cn(
          'h-[42px] w-full rounded-md border border-line-strong px-3.5 text-body-md outline-none',
          'transition-[border-color,box-shadow] duration-150 ease-out focus-visible:border-focus focus-visible:shadow-focus',
          muted ? 'bg-subtle text-fg-secondary' : 'bg-surface text-fg',
        )}
      />
      <div id={hintId} className="flex flex-col gap-1.5">
        {children}
      </div>
    </div>
  );
}

/** Your name as partners see it; it is changed in Personal information. */
export function NameField({ name }: { name: string }) {
  const t = useTranslations('Settings.Profile');
  return (
    <ReadOnlyField label={t('name')} value={name}>
      <Hint>{t('nameHint')}</Hint>
    </ReadOnlyField>
  );
}

/** "London, United Kingdom": it comes from Location & timezone. */
export function PlaceField({ place }: { place: string | null }) {
  const t = useTranslations('Settings.Profile');
  return (
    <ReadOnlyField label={t('place')} value={place ?? t('placeNone')} muted>
      <Hint>{t('placeHint')}</Hint>
      <Link href={settingsHref('location')} className={cn('w-fit text-body-md', LINK)}>
        {t('placeHintLink')}
      </Link>
    </ReadOnlyField>
  );
}

/** Splits the form: who you are above, what you match on below. */
export function StudyDetailsHeading() {
  const t = useTranslations('Settings.Profile');
  return (
    <div className="flex flex-col gap-0.5 pt-2">
      <h3 className="text-h4 font-semibold text-fg">{t('studyDetails')}</h3>
      <p className="text-caption text-fg-secondary">{t('studyDetailsBody')}</p>
    </div>
  );
}

/** What your profile shows, and the way to Privacy & visibility (design "What your profile shows"). */
export function ProfileShowsCard() {
  const t = useTranslations('Settings.Profile');
  return (
    <aside className="flex flex-col overflow-hidden rounded-xl border border-line">
      <div className="flex flex-col gap-0.5 px-4 py-3.5">
        <h3 className="text-body-md font-medium text-fg">{t('showsTitle')}</h3>
        <p className="text-caption text-fg-secondary">{t('showsBody')}</p>
      </div>
      <Link
        href={settingsHref('privacy')}
        className={cn(
          'flex items-center gap-2 border-t border-line px-4 pt-3 pb-3.5 text-body-md font-medium text-link',
          'transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none motion-reduce:transition-none',
        )}
      >
        <span className="min-w-0 flex-1">{t('showsLink')}</span>
        <ShellIcon name="chev-right" size={16} />
      </Link>
    </aside>
  );
}

/**
 * The Profile card both versions share (design "Section card" › "Profile"): the completion
 * row above it, then the heading with View my profile, and the form. The form's own footer
 * (Cancel and Save changes) sits at the bottom of the card.
 */
export function ProfileFormCard({
  completion,
  onSubmit,
  children,
}: {
  completion: ReactNode;
  onSubmit: (event: FormEvent) => void;
  children: ReactNode;
}) {
  const t = useTranslations('Settings.Profile');
  const titleId = useId();
  return (
    <>
      {completion}
      <form noValidate aria-labelledby={titleId} onSubmit={onSubmit}>
        <SettingsCard
          title={t('title')}
          subtitle={t('subtitle')}
          titleId={titleId}
          aside={<ViewProfileLink />}
          keepTitle
          className="max-md:p-5"
        >
          {children}
        </SettingsCard>
      </form>
    </>
  );
}

/** "United Kingdom · London" (the location step's summary) as "London, United Kingdom". */
export function placeFromSummary(summary: string | undefined): string | null {
  const parts = (summary ?? '').split(' · ').filter(Boolean);
  return parts.length > 0 ? parts.reverse().join(', ') : null;
}
