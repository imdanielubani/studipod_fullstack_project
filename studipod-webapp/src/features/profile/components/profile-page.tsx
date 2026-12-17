'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState, type KeyboardEvent } from 'react';

import { ShellIcon, type ShellIconName } from '@/components/ui/icon';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import { SAMPLE_POSTS, SAMPLE_SAVED } from '../lib/sample-profile';
import { Highlights, ProfileHeader } from './profile-header';
import { PostGrid } from './profile-posts';
import { useOwnProfileView, type OwnProfile } from './use-own-profile-view';

const TABS = [
  { id: 'posts', icon: 'grid' },
  { id: 'questions', icon: 'info' },
  { id: 'saved', icon: 'bookmark' },
  { id: 'about', icon: 'user' },
] as const satisfies readonly { id: string; icon: ShellIconName }[];

type TabId = (typeof TABS)[number]['id'];

function SettingsLink() {
  const t = useTranslations('Profile');
  return (
    <Link
      href={SHELL_ROUTES.settings}
      aria-label={t('openSettings')}
      className="grid size-11 place-items-center rounded-full text-fg transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none active:bg-subtle"
    >
      <ShellIcon name="settings" size={22} />
    </Link>
  );
}

/** Posts, Questions, Saved and About: labelled tabs on wide screens, icons on phones. */
function ProfileTabs({
  active,
  onChange,
  baseId,
}: {
  active: TabId;
  onChange: (tab: TabId) => void;
  baseId: string;
}) {
  const t = useTranslations('Profile.tabs');
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    const edge = { Home: 0, End: TABS.length - 1 }[event.key];
    if (step === undefined && edge === undefined) return;
    event.preventDefault();
    const next = edge ?? (index + (step ?? 0) + TABS.length) % TABS.length;
    onChange(TABS[next]!.id);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={t('label')}
      className="grid grid-cols-4 border-t border-line md:flex md:justify-center md:gap-14"
    >
      {TABS.map((tab, index) => {
        const isActive = tab.id === active;
        return (
          <button
            key={tab.id}
            ref={(node) => {
              refs.current[index] = node;
            }}
            type="button"
            role="tab"
            id={`${baseId}-tab-${tab.id}`}
            aria-selected={isActive}
            aria-controls={`${baseId}-panel`}
            aria-label={t(tab.id)}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              'relative -mt-px flex h-12 cursor-pointer items-center justify-center gap-1.5 border-t text-caption font-semibold tracking-[0.06em] uppercase md:h-[52px]',
              'transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none motion-reduce:transition-none',
              isActive ? 'border-fg text-fg' : 'border-transparent text-fg-secondary hover:text-fg',
            )}
          >
            <ShellIcon name={tab.icon} size={14} className="max-md:size-[22px]" />
            <span aria-hidden className="max-md:hidden">
              {t(tab.id)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function About({ profile }: { profile: OwnProfile }) {
  return (
    <dl className="flex animate-enter flex-col divide-y divide-line rounded-2xl border border-line bg-surface max-md:mx-4 md:mx-auto md:w-full md:max-w-[640px]">
      {profile.about.map((row) => (
        <div key={row.id} className="flex items-center justify-between gap-4 px-4 py-3.5 md:px-5">
          <dt className="text-body-md text-fg-secondary">{row.label}</dt>
          <dd className="text-right text-body-md font-medium text-fg">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function NoQuestions() {
  const t = useTranslations('Profile');
  return (
    <div className="flex animate-enter flex-col items-center gap-2 px-4 py-12 text-center">
      <span aria-hidden className="grid size-12 place-items-center rounded-full bg-warning-bg">
        <ShellIcon name="info" size={22} className="text-icon-warning" />
      </span>
      <p className="text-body-md font-semibold text-fg">{t('emptyQuestions')}</p>
      <p className="text-body-sm text-fg-secondary">{t('emptyQuestionsBody')}</p>
    </div>
  );
}

function TabPanel({ tab, profile }: { tab: TabId; profile: OwnProfile }) {
  const t = useTranslations('Profile');
  if (tab === 'about') return <About profile={profile} />;
  if (tab === 'saved') {
    return (
      <div className="flex flex-col gap-3">
        <p className="flex items-center gap-2 text-body-sm text-fg-secondary max-md:px-4">
          <ShellIcon name="eye-off" size={16} />
          {t('savedNote')}
        </p>
        <PostGrid posts={SAMPLE_SAVED} label={t('tabs.saved')} />
      </div>
    );
  }
  const posts =
    tab === 'questions' ? SAMPLE_POSTS.filter((post) => post.kind === 'question') : SAMPLE_POSTS;
  if (posts.length === 0) return <NoQuestions />;
  return <PostGrid key={tab} posts={posts} label={t(`tabs.${tab}`)} />;
}

/**
 * `/profile`, Account in the sidebar (design 25B · Account): your profile as other
 * candidates see it, with Edit profile (Settings › Profile), Share profile and Settings.
 * Phones: your name in the top bar with Back and a Settings gear, and the tab bar.
 */
export function ProfilePage() {
  const profile = useOwnProfileView();
  const baseId = useId();
  const [tab, setTab] = useState<TabId>('posts');
  usePhonePageHeader({
    title: profile.name,
    backHref: SHELL_ROUTES.home,
    hasTabBar: true,
    trailing: <SettingsLink />,
  });

  return (
    <div className="mx-auto flex w-full max-w-[936px] flex-col gap-6 max-md:-mx-4 max-md:w-auto md:gap-8">
      <div className="flex flex-col gap-5 max-md:px-4 md:gap-8">
        <ProfileHeader profile={profile} />
        <Highlights />
      </div>
      <div className="flex flex-col gap-4 md:gap-5">
        <ProfileTabs active={tab} onChange={setTab} baseId={baseId} />
        <div role="tabpanel" id={`${baseId}-panel`} aria-labelledby={`${baseId}-tab-${tab}`}>
          <TabPanel tab={tab} profile={profile} />
        </div>
      </div>
    </div>
  );
}
