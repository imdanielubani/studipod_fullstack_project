'use client';

import { useEffect, useState } from 'react';
import { z } from 'zod';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { isApiError } from '@/services/http/api-error';

import {
  NOTIFICATION_ERROR_CODES as CODES,
  type AnnouncementChallenge,
  type AnnouncementInput,
} from '../../api/contract';
import { useAnnouncementList, useStartAnnouncement } from '../../api/queries';
import {
  EMPTY_DRAFT,
  candidates,
  draftProblems,
  draftToInput,
  hasProblems,
  isWaiting,
  type AnnouncementDraft,
  type DraftField,
  type DraftProblems,
} from '../../lib/announcements';
import { formatCount } from '../../lib/format';
import { useNotificationPermissions } from '../../lib/permissions';
import { NOTIFICATIONS_CRUMB, NoNotificationsAccess, PushSetupWarning } from '../notifications-ui';
import { AnnouncementCodeDialog, ReviewAnnouncementDialog } from './announcement-dialogs';
import { AnnouncementComposer } from './announcement-composer';
import { AnnouncementHistory } from './announcement-history';

type Step =
  | { kind: 'review'; input: AnnouncementInput }
  | { kind: 'code'; input: AnnouncementInput; challenge: AnnouncementChallenge }
  | null;

const availableAtSchema = z.object({ availableAt: z.string() });
const isDraftField = (field: string): field is DraftField => field === 'title' || field === 'body';

/** The current time, moved on once `until` passes so a waiting button turns back on. */
function useNowUntil(until: string | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const delay = Date.parse(until) - Date.now();
    if (delay <= 0) return;
    const timer = setTimeout(() => setNow(Date.now()), delay + 250);
    return () => clearTimeout(timer);
  }, [until]);
  return now;
}

/** Notifications › Announcements: one message to every candidate, and what happened to each. */
export function AnnouncementsPage() {
  const { canView, canAnnounce } = useNotificationPermissions();
  const [page, setPage] = useState(1);
  const list = useAnnouncementList(page, canView);
  const start = useStartAnnouncement();
  const [draft, setDraft] = useState<AnnouncementDraft>(EMPTY_DRAFT);
  const [showProblems, setShowProblems] = useState(false);
  const [serverProblems, setServerProblems] = useState<DraftProblems>({});
  const [tooSoonUntil, setTooSoonUntil] = useState<string | null>(null);
  const [step, setStep] = useState<Step>(null);

  const data = list.data;
  const waitFrom = [data?.nextAllowedAt ?? null, tooSoonUntil]
    .filter((value): value is string => value !== null)
    .sort()
    .at(-1);
  const now = useNowUntil(waitFrom ?? null);
  const waitUntil = waitFrom && isWaiting(waitFrom, now) ? waitFrom : null;
  const pushAvailable = data?.pushAvailable ?? true;

  const header = (
    <PageHeader
      title="Announcements"
      description="Tell every candidate about something new or important, in the app and by push or email."
      breadcrumb={[NOTIFICATIONS_CRUMB, { label: 'Announcements' }]}
      stats={
        canView && data
          ? [
              { label: 'Active candidates', value: formatCount(data.audience) },
              { label: 'Sent', value: formatCount(data.total) },
            ]
          : undefined
      }
      showStatsOnPhone={false}
    />
  );

  if (!canView) {
    return (
      <>
        {header}
        <PageContent>
          <NoNotificationsAccess boxed />
        </PageContent>
      </>
    );
  }

  const changeDraft = (next: AnnouncementDraft) => {
    setDraft(next);
    setServerProblems({});
  };

  const tooSoon = (error: unknown) => {
    const meta = isApiError(error) ? availableAtSchema.safeParse(error.meta) : null;
    if (meta?.success) setTooSoonUntil(meta.data.availableAt);
    setStep(null);
    void list.refetch();
    notify.warning({
      id: 'announcement-too-soon',
      title: 'Another announcement went out a moment ago',
      description: 'One can go out every 10 minutes. Nothing was sent; try again shortly.',
    });
  };

  const review = () => {
    setShowProblems(true);
    if (hasProblems(draftProblems(draft)) || waitUntil) return;
    setStep({ kind: 'review', input: draftToInput(draft, pushAvailable) });
  };

  const sendCode = (input: AnnouncementInput) =>
    start.mutate(input, {
      onSuccess: (challenge) => setStep({ kind: 'code', input, challenge }),
      onError: (error) => {
        if (!isApiError(error)) return notifyRequestFailure(error);
        if (error.code === CODES.announcementTooSoon) return tooSoon(error);
        const fields = error.fieldErrors.filter((item) => isDraftField(item.field));
        if (fields.length > 0) {
          setServerProblems(
            Object.fromEntries(
              fields.map((item) => [item.field, 'Check this and try again.']),
            ) as DraftProblems,
          );
          setStep(null);
          return;
        }
        notifyRequestFailure(error);
      },
    });

  const sent = (input: AnnouncementInput) => {
    setStep(null);
    setDraft(EMPTY_DRAFT);
    setShowProblems(false);
    setPage(1);
    notify.success({
      id: 'announcement-queued',
      title: 'Announcement on its way',
      description: `“${input.title}” is going out to ${candidates(data?.audience ?? 0)}. The numbers below update as it sends.`,
    });
  };

  return (
    <>
      {header}
      <PageContent className="flex flex-col gap-5 pt-4 md:pt-0">
        {data && !data.pushAvailable ? <PushSetupWarning /> : null}
        {canAnnounce ? (
          data ? (
            <AnnouncementComposer
              draft={draft}
              onChange={changeDraft}
              serverProblems={serverProblems}
              showProblems={showProblems}
              audience={data.audience}
              pushAvailable={pushAvailable}
              waitUntil={waitUntil}
              onReview={review}
            />
          ) : null
        ) : (
          <Alert tone="info" title="You can view announcements">
            Sending one to every candidate needs the notifications.announce permission. Ask a Super
            Admin if you need it.
          </Alert>
        )}
        <AnnouncementHistory
          items={data?.items}
          total={data?.total ?? 0}
          page={page}
          onPage={setPage}
          isPending={list.isPending}
          isUpdating={list.isPlaceholderData}
          error={list.isError ? list.error : null}
          onRetry={() => void list.refetch()}
          isRetrying={list.isFetching}
        />
      </PageContent>
      {step?.kind === 'review' ? (
        <ReviewAnnouncementDialog
          input={step.input}
          audience={data?.audience ?? 0}
          isPending={start.isPending}
          onSend={() => sendCode(step.input)}
          onClose={() => setStep(null)}
        />
      ) : null}
      {step?.kind === 'code' ? (
        <AnnouncementCodeDialog
          challenge={step.challenge}
          onResent={(challenge) => setStep({ ...step, challenge })}
          onBack={() => setStep({ kind: 'review', input: step.input })}
          onClose={() => setStep(null)}
          onDone={() => sent(step.input)}
          onTooSoon={tooSoon}
        />
      ) : null}
    </>
  );
}
