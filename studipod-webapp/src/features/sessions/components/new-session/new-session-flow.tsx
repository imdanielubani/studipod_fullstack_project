'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { QueryClientContext } from '@tanstack/react-query';
import { useContext, useEffect, useRef, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/components/ui/icon';
import { notify } from '@/components/ui/toast';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import type { OnboardingProgress } from '@/features/onboarding/api';
import { onboardingKeys } from '@/features/onboarding/hooks/use-onboarding';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';

import type { ApiSession } from '../../api/contract';
import { sessionsApi, sessionsKeys } from '../../hooks/use-sessions';
import { SESSIONS_ROUTES } from '../../lib/sample-sessions';
import { isLive, useBookingRules, useSessionsStore } from '../../lib/sessions-store';
import { PractiseNowDialog } from '../practise-now-dialog';
import { SessionsSync, useSessionsProblemToast } from '../sessions-sync';
import { DetailsStep } from './details-step';
import {
  buildProposedSessions,
  chosenTime,
  findClash,
  initialDraft,
  NEW_SESSION_STEPS,
  newSessionInput,
  type NewSessionDraft,
  type NewSessionStep,
  type SessionType,
  type StartingTime,
} from './new-session-data';
import { namesOf, SessionSummary, StepActions, Stepper } from './new-session-parts';
import { ReviewStep } from './review-step';
import { whoWhenProblems, WhoWhenStep } from './who-when-step';
import { useSessionsToday } from '../use-sessions-today';
import { WeeklyAllowance } from './weekly-allowance';

type NewSessionFlowProps = {
  /** A partner to invite already (from "Invite to a session" on their profile): `?with=`. */
  inviteeId?: string | null;
  /** A day and start already chosen (from a free slot in Calendar): `?date=&start=`. */
  startingTime?: StartingTime;
  /** Start on Practise now rather than a scheduled session: `?type=now`. */
  sessionType?: SessionType;
};

function isStepValid(step: NewSessionStep, draft: NewSessionDraft): boolean {
  if (step === 'details') return Boolean(draft.subject);
  if (step === 'whoWhen') {
    const problems = whoWhenProblems(draft);
    return !problems.who && !problems.when;
  }
  return true;
}

/**
 * New session (design 17 "New session"): Details, Who & when, then Review, with a "Your
 * session" summary that fills in as choices are made. UI only: sending adds the invitation
 * to Upcoming as Proposed for this visit, confirms with a toast and returns to Sessions.
 */
export function NewSessionFlow({
  inviteeId = null,
  startingTime,
  sessionType = 'scheduled',
}: NewSessionFlowProps) {
  useSessionsToday();
  const t = useTranslations('Sessions.newSession');
  const router = useRouter();
  const isWide = useMediaQuery(TABLET_UP);
  const upcoming = useSessionsStore((state) => state.upcoming);
  const addProposedSession = useSessionsStore((state) => state.addProposedSession);
  // Only the API needs the query cache; the built-in sample works without one.
  const queryClient = useContext(QueryClientContext);
  const showProblem = useSessionsProblemToast();
  const rules = useBookingRules();
  const exams = useSessionsStore((state) => state.exams);
  // Starts at the candidate's usual session length (Settings › Profile), when already loaded.
  const [draft, setDraft] = useState(() =>
    initialDraft(
      inviteeId,
      startingTime,
      sessionType,
      queryClient?.getQueryData<OnboardingProgress>(onboardingKeys.progress)?.answers['study-style']
        ?.sessionMinutes ?? null,
    ),
  );
  const [instant, setInstant] = useState<ApiSession | null>(null);
  const [step, setStep] = useState<NewSessionStep>('details');
  const [showErrors, setShowErrors] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const hasMoved = useRef(false);

  usePhonePageHeader({ title: t('title'), backHref: SESSIONS_ROUTES.list, hasTabBar: false });

  const stepIndex = NEW_SESSION_STEPS.indexOf(step);
  const clash = draft.type === 'scheduled' ? findClash(upcoming, chosenTime(draft)) : null;

  // After a step change, move focus to the new step's heading (not on the first render).
  useEffect(() => {
    if (!hasMoved.current) return;
    headingRef.current?.focus({ preventScroll: true });
    headingRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [step]);

  const update = (patch: Partial<NewSessionDraft>) =>
    setDraft((current) => ({ ...current, ...patch }));

  const goTo = (next: NewSessionStep) => {
    hasMoved.current = true;
    setShowErrors(false);
    setStep(next);
  };

  const announceSent = () => {
    const { names, count } = namesOf(draft, 'name');
    notify.success({
      id: 'session-invitation-sent',
      title: t('toast.title'),
      description:
        draft.type === 'now'
          ? t('toast.bodyNow', { names, count })
          : t('toast.body', { names, count, days: rules.requestExpiryDays }),
      dismissLabel: t('toast.dismiss'),
    });
  };

  // With the API: send it, then wait with Practise now or go back to Sessions.
  const sendLive = async () => {
    const examId = (exams?.find((exam) => exam.name === draft.exam) ?? exams?.[0])?.id;
    const input = examId ? newSessionInput(draft, examId) : null;
    if (!input) return;
    setIsSending(true);
    try {
      const session = await (await sessionsApi()).create(input);
      await queryClient?.invalidateQueries({ queryKey: sessionsKeys.all });
      if (session.kind === 'instant') {
        setInstant(session);
        return;
      }
      announceSent();
      router.push(SESSIONS_ROUTES.list);
    } catch (error) {
      showProblem(error);
      setIsSending(false);
    }
  };

  const send = () => {
    if (isLive()) {
      void sendLive();
      return;
    }
    const sessions = buildProposedSessions(draft);
    if (sessions.length === 0) return;
    setIsSending(true);
    sessions.forEach((session) => addProposedSession(session));
    announceSent();
    router.push(SESSIONS_ROUTES.list);
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (step === 'review') {
      send();
      return;
    }
    if (!isStepValid(step, draft) || (step === 'whoWhen' && clash)) {
      setShowErrors(true);
      return;
    }
    const next = NEW_SESSION_STEPS[stepIndex + 1];
    if (next) goTo(next);
  };

  const goBack = () => {
    const previous = NEW_SESSION_STEPS[stepIndex - 1];
    if (previous) goTo(previous);
  };

  const stepName = t(`steps.${step}`);

  return (
    <div className="flex flex-1 flex-col gap-4 max-md:pb-24 md:gap-6">
      <nav aria-label={t('breadcrumb')} className="hidden md:block">
        <ol className="flex items-center gap-2 text-body-md font-medium">
          <li>
            <Link
              href={SESSIONS_ROUTES.list}
              className="rounded-sm text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
            >
              {t('sessions')}
            </Link>
          </li>
          <li aria-hidden>
            <ShellIcon name="chev-right" size={16} className="text-icon" />
          </li>
          <li aria-current="page" className="text-fg-secondary">
            {t('title')}
          </li>
        </ol>
      </nav>

      <SessionsSync />
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h1 className="sr-only text-h1 font-bold text-fg md:not-sr-only">{t('title')}</h1>
        <WeeklyAllowance />
      </div>

      <Stepper step={step} />

      <div className="grid items-start gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_342px]">
        <form
          noValidate
          onSubmit={onSubmit}
          aria-labelledby="new-session-step"
          className="flex min-w-0 flex-col gap-6 md:rounded-2xl md:border md:border-line md:bg-surface md:p-6"
        >
          <h2
            id="new-session-step"
            ref={headingRef}
            tabIndex={-1}
            className="text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase outline-none md:sr-only"
          >
            {t('steps.heading', { number: stepIndex + 1, name: stepName })}
          </h2>

          {/* Keyed so each step arrives with its own entrance. */}
          <div key={step} className="flex animate-enter flex-col">
            {step === 'details' ? (
              <DetailsStep draft={draft} onChange={update} showErrors={showErrors} />
            ) : null}
            {step === 'whoWhen' ? (
              <WhoWhenStep draft={draft} onChange={update} showErrors={showErrors} clash={clash} />
            ) : null}
            {step === 'review' ? <ReviewStep draft={draft} onChange={update} /> : null}
          </div>

          <StepActions>
            {step === 'details' ? (
              <Button variant="secondary" onClick={() => router.push(SESSIONS_ROUTES.list)}>
                {t('actions.cancel')}
              </Button>
            ) : (
              <Button variant="secondary" onClick={goBack} disabled={isSending}>
                <ShellIcon name="chev-left" size={16} className="max-md:hidden" />
                {t('actions.back')}
              </Button>
            )}
            {step === 'review' ? (
              <Button type="submit" isLoading={isSending}>
                <ShellIcon name="calendar" size={16} />
                {t('review.send')}
              </Button>
            ) : (
              <Button type="submit" disabled={step === 'whoWhen' && Boolean(clash)}>
                {step === 'whoWhen' && !isWide ? t('actions.nextReview') : t('actions.next')}
              </Button>
            )}
          </StepActions>
        </form>

        <SessionSummary draft={draft} clash={clash} />
      </div>

      <PractiseNowDialog
        open={instant !== null}
        session={instant}
        onClose={() => {
          setInstant(null);
          router.push(SESSIONS_ROUTES.list);
        }}
      />
    </div>
  );
}
