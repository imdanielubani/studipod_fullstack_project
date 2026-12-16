'use client';

import { format } from 'date-fns';
import { useEffect, useState } from 'react';
import { z } from 'zod';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { useDebouncedValue } from '@/features/email-settings/lib/hooks';
import { isApiError } from '@/services/http/api-error';

import {
  NOTIFICATION_ERROR_CODES as CODES,
  type Announcement,
  type AnnouncementAudience,
  type AnnouncementChallenge,
  type AnnouncementInput,
  type AudienceFilter,
} from '../../api/contract';
import {
  useAnnouncementList,
  useAudienceCount,
  useAudienceOptions,
  useCancelAnnouncement,
  useStartAnnouncement,
} from '../../api/queries';
import {
  EMPTY_DRAFT,
  audienceWords,
  draftFilter,
  draftProblems,
  draftToInput,
  hasProblems,
  isWaiting,
  nameAudience,
  people,
  scheduleWhenInline,
  type AnnouncementDraft,
  type DraftField,
  type DraftProblems,
} from '../../lib/announcements';
import { formatCount } from '../../lib/format';
import { useNotificationPermissions } from '../../lib/permissions';
import { NOTIFICATIONS_CRUMB, NoNotificationsAccess, PushSetupWarning } from '../notifications-ui';
import {
  AnnouncementCodeDialog,
  CancelAnnouncementDialog,
  ReviewAnnouncementDialog,
} from './announcement-dialogs';
import { AnnouncementComposer } from './announcement-composer';
import { AnnouncementHistory } from './announcement-history';

type Review = { input: AnnouncementInput; audience: AnnouncementAudience; reach?: number };
type Step =
  | ({ kind: 'review' } & Review)
  | ({ kind: 'code'; challenge: AnnouncementChallenge } & Review)
  | null;

const availableAtSchema = z.object({ availableAt: z.string() });
const isDraftField = (field: string): field is DraftField => field === 'title' || field === 'body';
/** The audience count waits this long after the last change. */
const COUNT_DEBOUNCE_MS = 400;
/** The schedule checks ("at least 10 minutes from now") use a clock that moves on. */
const CLOCK_TICK_MS = 30_000;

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

/** The current time, every 30 seconds. */
function useClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

const lowerFirst = (text: string) => `${text.charAt(0).toLowerCase()}${text.slice(1)}`;

const availableAtOf = (error: unknown): string | null => {
  const meta = isApiError(error) ? availableAtSchema.safeParse(error.meta) : null;
  return meta?.success ? meta.data.availableAt : null;
};

/**
 * Notifications › Announcements: one message to every candidate or the ones chosen by home
 * country and exam, sent now or at a chosen time, and what happened to each.
 */
export function AnnouncementsPage() {
  const { canView, canAnnounce } = useNotificationPermissions();
  const [page, setPage] = useState(1);
  const list = useAnnouncementList(page, canView);
  const options = useAudienceOptions(canView && canAnnounce);
  const start = useStartAnnouncement();
  const cancel = useCancelAnnouncement();
  const [draft, setDraft] = useState<AnnouncementDraft>(EMPTY_DRAFT);
  const [showProblems, setShowProblems] = useState(false);
  const [serverProblems, setServerProblems] = useState<DraftProblems>({});
  const [tooSoonUntil, setTooSoonUntil] = useState<string | null>(null);
  const [step, setStep] = useState<Step>(null);
  const [cancelling, setCancelling] = useState<Announcement | null>(null);
  const clock = useClock();

  const filter = draftFilter(draft);
  const filterKey = JSON.stringify(filter);
  const settledKey = useDebouncedValue(filterKey, COUNT_DEBOUNCE_MS);
  const settled = JSON.parse(settledKey) as AudienceFilter;
  const count = useAudienceCount(settled, canView && canAnnounce);
  const isSettling = settledKey !== filterKey;

  const data = list.data;
  const waitFrom = [data?.nextAllowedAt ?? null, tooSoonUntil]
    .filter((value): value is string => value !== null)
    .sort()
    .at(-1);
  const waitNow = useNowUntil(waitFrom ?? null);
  const waitUntil = waitFrom && isWaiting(waitFrom, Math.max(waitNow, clock)) ? waitFrom : null;
  const pushAvailable = data?.pushAvailable ?? true;
  const scheduledCount = data?.items.filter((item) => item.status === 'scheduled').length ?? 0;

  const header = (
    <PageHeader
      title="Announcements"
      description="Tell candidates about something new or important, in the app and by push or email, now or at a time you choose."
      breadcrumb={[NOTIFICATIONS_CRUMB, { label: 'Announcements' }]}
      stats={
        canView && data
          ? [
              { label: 'Active candidates', value: formatCount(data.audience) },
              { label: 'Scheduled', value: formatCount(scheduledCount) },
              { label: 'Announcements', value: formatCount(data.total) },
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

  const named = (input: AnnouncementInput): AnnouncementAudience =>
    nameAudience(input.audience, options.data ?? { countries: [], exams: [] });

  /** Another announcement holds the time: "send now" waits; a scheduled time needs changing. */
  const timeTaken = (error: unknown, isScheduled: boolean) => {
    const availableAt = availableAtOf(error);
    setStep(null);
    void list.refetch();
    if (isScheduled) {
      setServerProblems({
        schedule: `Another announcement goes out within 10 minutes of that time.${
          availableAt ? ` The next free time is ${format(new Date(availableAt), 'HH:mm')}.` : ''
        }`,
      });
      setShowProblems(true);
      return;
    }
    if (availableAt) setTooSoonUntil(availableAt);
    notify.warning({
      id: 'announcement-too-soon',
      title: 'Another announcement goes out around now',
      description:
        'Two can’t start within 10 minutes of each other. Nothing was sent; try again shortly or schedule it.',
    });
  };

  const review = () => {
    setShowProblems(true);
    if (hasProblems(draftProblems(draft, Date.now()))) return;
    if (waitUntil && draft.sendMode === 'now') return;
    const input = draftToInput(draft, pushAvailable);
    const reach = isSettling ? undefined : count.data;
    setStep({ kind: 'review', input, audience: named(input), reach });
  };

  const fieldProblems = (error: unknown): boolean => {
    if (!isApiError(error)) return false;
    if (error.code === CODES.scheduleOutOfRange) {
      setServerProblems({
        schedule: 'Choose a time at least 10 minutes and at most 30 days ahead.',
      });
      return true;
    }
    if (error.code === CODES.unknownAudience) {
      void options.refetch();
      setServerProblems({
        audience: 'One of your choices left the catalogue. Remove it and try again.',
      });
      return true;
    }
    const fields = error.fieldErrors.filter((item) => isDraftField(item.field));
    if (fields.length === 0) return false;
    setServerProblems(
      Object.fromEntries(
        fields.map((item) => [item.field, 'Check this and try again.']),
      ) as DraftProblems,
    );
    return true;
  };

  const sendCode = ({ input, audience, reach }: Review) =>
    start.mutate(input, {
      onSuccess: (challenge) => setStep({ kind: 'code', challenge, input, audience, reach }),
      onError: (error) => {
        if (!isApiError(error)) return notifyRequestFailure(error);
        if (error.code === CODES.announcementTooSoon) return timeTaken(error, false);
        if (error.code === CODES.announcementTimeTaken) return timeTaken(error, true);
        if (fieldProblems(error)) {
          setShowProblems(true);
          setStep(null);
          return;
        }
        notifyRequestFailure(error);
      },
    });

  const done = (current: Review) => {
    setStep(null);
    setDraft(EMPTY_DRAFT);
    setShowProblems(false);
    setPage(1);
    const words = audienceWords(current.audience);
    const who = lowerFirst(words);
    const reach = current.reach === undefined ? '' : ` (${people(current.reach)})`;
    if (current.input.scheduledAt) {
      notify.success({
        id: 'announcement-scheduled',
        title: 'Announcement scheduled',
        description: `“${current.input.title}” goes to ${who} ${scheduleWhenInline(current.input.scheduledAt)}. You can cancel it until then.`,
      });
      return;
    }
    notify.success({
      id: 'announcement-queued',
      title: 'Announcement on its way',
      description: `“${current.input.title}” is going out to ${who}${reach}. The numbers below update as it sends.`,
    });
  };

  const confirmCancel = (item: Announcement) =>
    cancel.mutate(item.id, {
      onSuccess: () => {
        setCancelling(null);
        notify.success({
          id: 'announcement-cancelled',
          title: 'Announcement cancelled',
          description: `“${item.title}” won’t be sent.`,
        });
      },
      onError: (error) => {
        setCancelling(null);
        if (isApiError(error) && error.code === CODES.notCancellable) {
          notify.warning({
            id: 'announcement-not-cancellable',
            title: 'It has already started',
            description: `“${item.title}” started sending, so it can’t be cancelled any more.`,
          });
          return;
        }
        notifyRequestFailure(error);
      },
    });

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
              everyone={data.audience}
              audienceOptions={options.data}
              reach={{
                count: count.data,
                isCounting: isSettling || count.isFetching,
                isError: count.isError,
              }}
              pushAvailable={pushAvailable}
              waitUntil={waitUntil}
              now={clock}
              onReview={review}
            />
          ) : null
        ) : (
          <Alert tone="info" title="You can view announcements">
            Sending or scheduling one, and cancelling a scheduled one, needs the
            notifications.announce permission. Ask a Super Admin if you need it.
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
          onCancel={canAnnounce ? setCancelling : undefined}
        />
      </PageContent>
      {step?.kind === 'review' ? (
        <ReviewAnnouncementDialog
          input={step.input}
          audience={step.audience}
          reach={step.reach}
          isPending={start.isPending}
          onSend={() => sendCode(step)}
          onClose={() => setStep(null)}
        />
      ) : null}
      {step?.kind === 'code' ? (
        <AnnouncementCodeDialog
          isScheduled={step.input.scheduledAt !== null}
          challenge={step.challenge}
          onResent={(challenge) => setStep({ ...step, challenge })}
          onBack={() =>
            setStep({
              kind: 'review',
              input: step.input,
              audience: step.audience,
              reach: step.reach,
            })
          }
          onClose={() => setStep(null)}
          onDone={() => done(step)}
          onTooSoon={(error) => timeTaken(error, step.input.scheduledAt !== null)}
        />
      ) : null}
      {cancelling ? (
        <CancelAnnouncementDialog
          announcement={cancelling}
          isPending={cancel.isPending}
          onConfirm={() => confirmCancel(cancelling)}
          onClose={() => setCancelling(null)}
        />
      ) : null}
    </>
  );
}
