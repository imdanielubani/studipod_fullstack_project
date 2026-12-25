'use client';

import { useQueryClient } from '@tanstack/react-query';
import { CloudOff, SearchX, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { UserSessionsTab } from '@/features/booking-management/components/user-sessions-tab';
import { UserModerationTab } from '@/features/moderation-management/components/user-moderation-tab';
import { useBookingsPermissions } from '@/features/booking-management/lib/permissions';
import { UserMatchingTab } from '@/features/matching-management/components/user-matching-tab';
import { useMatchingPermissions } from '@/features/matching-management/lib/permissions';
import { isApiError } from '@/services/http/api-error';

import {
  USERS_ERROR_CODES,
  type DeactivationRequest,
  type UserAction,
  type UserList,
  type UserProfile,
} from '../../api/contract';
import { useUserProfile, usersKeys } from '../../api/queries';
import { PLAN_LABELS, STATUS_LABELS, STATUS_TONES, formatLastActive } from '../../lib/format';
import { useUserPermissions } from '../../lib/permissions';
import { UserActionDialog } from '../user-action-dialog';
import { ChangePlanDialog } from './change-plan-dialog';
import { ActivityTab, ExamsTab, SupportTab } from './other-tabs';
import { NOT_GIVEN, headerDescription } from './present';
import { ProfileTab, RestrictionBanner } from './profile-tab';
import {
  profileTabsFor,
  ProfileSkeleton,
  ProfileTabs,
  StateCard,
  panelId,
  tabId,
  type ProfileTabKey,
} from './profile-ui';

const ALL_USERS = { label: 'All users', href: '/users' };

/** The header's action for each status (the API decides what is really allowed). */
const HEADER_ACTIONS: Partial<
  Record<UserProfile['status'], { action: UserAction; label: string }>
> = {
  active: { action: 'block', label: 'Block' },
  suspended: { action: 'reactivate', label: 'Reactivate' },
  blocked: { action: 'unblock', label: 'Unblock' },
};

/** The name from a list already loaded, so the header can show it while the profile loads. */
function useKnownName(id: string): string | null {
  const queryClient = useQueryClient();
  for (const [, data] of queryClient.getQueriesData<UserList>({ queryKey: usersKeys.lists() })) {
    const row = data?.items.find((item) => item.id === id);
    if (row) return row.name;
  }
  const requests = queryClient.getQueryData<DeactivationRequest[]>(
    usersKeys.deactivationRequests(),
  );
  return requests?.find((request) => request.userId === id)?.name ?? null;
}

const isNotFound = (error: unknown) =>
  isApiError(error) && (error.status === 404 || error.code === USERS_ERROR_CODES.notFound);

/** A header with only the breadcrumb, title and "User profile" (errors and not found). */
function ReducedHeader({ title }: { title: string }) {
  return (
    <PageHeader
      title={title}
      description="User profile"
      breadcrumb={[ALL_USERS, { label: title }]}
    />
  );
}

function TabPanel({ tab, children }: { tab: ProfileTabKey; children: ReactNode }) {
  return (
    <div
      key={tab}
      id={panelId(tab)}
      role="tabpanel"
      aria-labelledby={tabId(tab)}
      className="flex flex-col gap-6 outline-none"
      tabIndex={-1}
    >
      {children}
    </div>
  );
}

/**
 * Users › one candidate: header with status and the action that fits it, then
 * Profile, Exams, Activity, Matching (with matching.view), Sessions (with bookings.view),
 * Moderation and Support. Contact details stay masked unless shown for 10 minutes with
 * a reason and an emailed code.
 */
export function UserProfilePage({ id }: { id: string }) {
  const { canView, canManage } = useUserPermissions();
  const { canView: canViewMatching } = useMatchingPermissions();
  const { canView: canViewSessions } = useBookingsPermissions();
  const profile = useUserProfile(id);
  const knownName = useKnownName(id);
  const [tab, setTab] = useState<ProfileTabKey>('profile');
  const [action, setAction] = useState<UserAction | null>(null);
  const [isChangingPlan, setIsChangingPlan] = useState(false);

  if (!canView) {
    return (
      <>
        <ReducedHeader title={knownName ?? 'User profile'} />
        <PageContent className="pt-4 md:pt-0">
          <StateCard
            icon={ShieldAlert}
            title="You don’t have access to this page"
            description="It needs the users.view permission. Ask a Super Admin if you need it."
          />
        </PageContent>
      </>
    );
  }

  if (profile.isError) {
    if (isNotFound(profile.error)) {
      return (
        <>
          <ReducedHeader title={id} />
          <PageContent className="pt-4 md:pt-0">
            <StateCard
              icon={SearchX}
              title="We couldn’t find this user"
              description="The account may have been deleted. Check the user ID and try again."
              actions={
                <Link href="/users" className={buttonVariants({ variant: 'secondary' })}>
                  Back to all users
                </Link>
              }
            />
          </PageContent>
        </>
      );
    }
    const reference = isApiError(profile.error) ? profile.error.requestId : undefined;
    return (
      <>
        <ReducedHeader title={knownName ?? 'User profile'} />
        <PageContent className="pt-4 md:pt-0">
          <StateCard
            icon={CloudOff}
            tone="danger"
            title="We couldn’t load this profile"
            description={
              reference
                ? `Their account hasn’t changed. Try again. If it keeps happening, quote reference ${reference}.`
                : 'Their account hasn’t changed. Try again. If it keeps happening, check your connection.'
            }
            actions={
              <>
                <Button
                  variant="secondary"
                  onClick={() => void profile.refetch()}
                  isLoading={profile.isFetching}
                  loadingLabel="Trying again…"
                >
                  Try again
                </Button>
                <Link href="/users" className={buttonVariants({ variant: 'ghost' })}>
                  Back to all users
                </Link>
              </>
            }
          />
        </PageContent>
      </>
    );
  }

  const data = profile.data;
  const name = data?.name ?? knownName ?? 'User profile';
  const headerAction = data && canManage ? HEADER_ACTIONS[data.status] : undefined;

  return (
    <>
      <PageHeader
        title={name}
        breadcrumb={[ALL_USERS, { label: name }]}
        leading={
          data ? <Avatar size="lg" initials={data.initials} photoUrl={data.photoUrl} /> : undefined
        }
        description={data ? headerDescription(data) : undefined}
        badge={
          data ? (
            <Badge tone={STATUS_TONES[data.status]} showDot className="max-md:hidden">
              {STATUS_LABELS[data.status]}
            </Badge>
          ) : undefined
        }
        stats={
          data
            ? [
                { label: 'Plan', value: PLAN_LABELS[data.plan] },
                { label: 'Country', value: data.about.country?.name ?? NOT_GIVEN },
                {
                  label: 'Last active',
                  value: formatLastActive(data.lastActiveAt, data.isOnline),
                },
              ]
            : undefined
        }
        showStatsOnPhone={false}
        actions={
          headerAction ? (
            <Button
              variant="secondary"
              onClick={() => setAction(headerAction.action)}
              aria-haspopup="dialog"
              className="max-md:hidden"
            >
              {headerAction.label}
            </Button>
          ) : undefined
        }
      />
      <PageContent className="flex flex-col gap-4 pt-4 md:gap-4 md:pt-0 lg:gap-6">
        <ProfileTabs
          value={tab}
          onChange={setTab}
          tabs={profileTabsFor({ matching: canViewMatching, sessions: canViewSessions })}
        />
        {data ? (
          <TabPanel tab={tab}>
            {tab === 'profile' ? (
              <>
                <RestrictionBanner restriction={data.restriction} />
                <ProfileTab
                  profile={data}
                  canManage={canManage}
                  onShowContact={() => setAction('show-contact')}
                  onChangePlan={() => setIsChangingPlan(true)}
                  onSignOutEverywhere={() => setAction('sign-out-everywhere')}
                  onResetTwoStep={() => setAction('reset-two-step')}
                />
              </>
            ) : null}
            {tab === 'exams' ? <ExamsTab exams={data.exams} /> : null}
            {tab === 'activity' ? <ActivityTab activity={data.activity} /> : null}
            {tab === 'matching' && canViewMatching ? <UserMatchingTab userId={data.id} /> : null}
            {tab === 'sessions' && canViewSessions ? <UserSessionsTab userId={data.id} /> : null}
            {tab === 'moderation' ? <UserModerationTab userId={data.id} /> : null}
            {tab === 'support' ? <SupportTab tickets={data.support} /> : null}
          </TabPanel>
        ) : (
          <ProfileSkeleton />
        )}
      </PageContent>

      {data && action ? (
        <UserActionDialog
          action={action}
          user={{ id: data.id, name: data.name, firstName: data.firstName }}
          onClose={() => setAction(null)}
        />
      ) : null}
      {data && isChangingPlan ? (
        <ChangePlanDialog
          user={{ id: data.id, name: data.name }}
          currentPlan={data.plan}
          onClose={() => setIsChangingPlan(false)}
        />
      ) : null}
    </>
  );
}
