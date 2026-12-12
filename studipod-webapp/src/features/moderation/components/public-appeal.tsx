'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent, type ReactNode } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { IconBadge } from '@/components/ui/icon-badge';
import { ROUTES } from '@/constants/routes';
import { AuthHeading } from '@/features/authentication/components/auth-parts';
import { AuthShell } from '@/features/authentication/components/auth-shell';

import type { TokenDecision } from '../api';
import {
  appealProblemOf,
  supportEmailOf,
  useTokenAppeal,
  useTokenDecision,
  type AppealProblem,
} from '../hooks/use-moderation';
import { longDay } from '../lib/notice-format';
import { AppealField, isAppealReady } from './appeal-field';

type Screen =
  | { kind: 'checking' }
  | { kind: 'invalid' }
  | { kind: 'used' }
  | { kind: 'expired' }
  | { kind: 'form'; decision: TokenDecision }
  | { kind: 'failed' };

/**
 * `/appeal?token=…` from a decision email: appeal without logging in (suspended and closed
 * accounts can't). Shows the decision, the form and a sent state; a used, expired or
 * unknown link says so instead.
 */
export function PublicAppeal({ token }: { token: string | null }) {
  const t = useTranslations('Moderation.Public');
  const ta = useTranslations('Moderation.Appeal');
  const decision = useTokenDecision(token);
  const [isSent, setIsSent] = useState(false);
  const [usedOnSubmit, setUsedOnSubmit] = useState(false);
  const [invalidOnSubmit, setInvalidOnSubmit] = useState(false);
  const [closedOnSubmit, setClosedOnSubmit] = useState(false);
  const [errorEmail, setErrorEmail] = useState<string | null>(null);
  // The backend sends the support address with the decision and with link errors, since
  // people here can't log in to reach Help.
  const supportEmail = decision.data?.supportEmail ?? supportEmailOf(decision.error) ?? errorEmail;

  const screen = ((): Screen => {
    if (!token || invalidOnSubmit) return { kind: 'invalid' };
    if (usedOnSubmit) return { kind: 'used' };
    if (closedOnSubmit) return { kind: 'expired' };
    if (decision.isPending) return { kind: 'checking' };
    if (decision.isError) {
      return appealProblemOf(decision.error) === 'invalidLink'
        ? { kind: 'invalid' }
        : { kind: 'failed' };
    }
    if (decision.data.alreadyAppealed) return { kind: 'used' };
    // Compared with when the link was checked, so the page doesn't change by itself.
    if (Date.parse(decision.data.appealBy) < decision.dataUpdatedAt) return { kind: 'expired' };
    return { kind: 'form', decision: decision.data };
  })();

  if (isSent) {
    return (
      <Ending
        badge={<IconBadge icon="/icons/ui/check-32-success.svg" size="lg" tone="success" />}
        title={t('sentTitle')}
        body={t('sentBody')}
        supportEmail={supportEmail}
      />
    );
  }
  if (screen.kind === 'invalid' || screen.kind === 'used' || screen.kind === 'expired') {
    const isUsed = screen.kind === 'used';
    return (
      <Ending
        badge={
          <IconBadge
            icon={isUsed ? '/icons/ui/check-32-success.svg' : '/icons/ui/clock-28-warning.svg'}
            size={isUsed ? 'lg' : 'md'}
            tone={isUsed ? 'success' : 'warning'}
          />
        }
        title={t(`${screen.kind}Title`)}
        body={t(`${screen.kind}Body`)}
        supportEmail={supportEmail}
      />
    );
  }

  return (
    <AuthShell>
      <AuthHeading title={t('title')} subtitle={t('subtitle')} />
      {screen.kind === 'checking' ? (
        <p role="status" className="animate-fade-in text-body-md text-fg-tertiary">
          {t('checking')}
        </p>
      ) : null}
      {screen.kind === 'failed' ? (
        <Alert tone="danger" title={ta('errorTitle')}>
          {ta('errors.other')}
        </Alert>
      ) : null}
      {screen.kind === 'form' && token ? (
        <AppealForm
          token={token}
          decision={screen.decision}
          onSent={() => setIsSent(true)}
          onUsed={() => setUsedOnSubmit(true)}
          onInvalid={() => setInvalidOnSubmit(true)}
          onClosed={() => setClosedOnSubmit(true)}
          onSupportEmail={setErrorEmail}
        />
      ) : null}
    </AuthShell>
  );
}

type EndingProps = {
  badge: ReactNode;
  title: string;
  body: string;
  supportEmail: string | null;
};

function Ending({ badge, title, body, supportEmail }: EndingProps) {
  const t = useTranslations('Moderation.Public');
  return (
    <AuthShell>
      <AuthHeading badge={badge} title={title} subtitle={body} />
      <p className="animate-fade-in text-body-md text-fg-secondary">
        {supportEmail ? t('helpWithEmail', { email: supportEmail }) : t('helpNoEmail')}
      </p>
      <div className="flex flex-col gap-3">
        {supportEmail ? (
          <a
            href={`mailto:${supportEmail}`}
            className={buttonVariants({ variant: 'primary', fullWidth: true })}
          >
            {t('contactSupport')}
          </a>
        ) : null}
        <Link
          href={ROUTES.login}
          className={buttonVariants({ variant: 'secondary', fullWidth: true })}
        >
          {t('logIn')}
        </Link>
      </div>
    </AuthShell>
  );
}

type AppealFormProps = {
  token: string;
  decision: TokenDecision;
  onSent: () => void;
  onUsed: () => void;
  onInvalid: () => void;
  /** The time to appeal ran out while the page was open. */
  onClosed: () => void;
  /** A support address that came with an error, for the ending screens. */
  onSupportEmail: (email: string) => void;
};

function AppealForm({
  token,
  decision,
  onSent,
  onUsed,
  onInvalid,
  onClosed,
  onSupportEmail,
}: AppealFormProps) {
  const t = useTranslations('Moderation');
  const send = useTokenAppeal();
  const [message, setMessage] = useState('');
  const [isTooShort, setIsTooShort] = useState(false);
  const [problem, setProblem] = useState<AppealProblem | null>(null);

  const rows = [
    { label: t('Public.decision'), value: t(`kinds.${decision.kind}`) },
    { label: t('Public.reason'), value: t(`reasons.${decision.reasonCategory}`) },
    { label: t('Public.decided'), value: longDay(decision.createdAt) },
    { label: t('Public.appealBy'), value: longDay(decision.appealBy) },
  ];

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (send.isPending) return;
    if (!isAppealReady(message)) {
      setIsTooShort(true);
      return;
    }
    setProblem(null);
    send.mutate(
      { token, message },
      {
        onSuccess: onSent,
        onError: (error) => {
          const found = appealProblemOf(error);
          const email = supportEmailOf(error);
          if (email) onSupportEmail(email);
          if (found === 'already') onUsed();
          else if (found === 'invalidLink') onInvalid();
          else if (found === 'closed') onClosed();
          else setProblem(found);
        },
      },
    );
  };

  return (
    <form noValidate onSubmit={submit} className="flex animate-enter flex-col gap-5">
      <dl className="flex flex-col rounded-xl border border-line bg-canvas px-4">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-baseline justify-between gap-4 border-line py-3 not-first:border-t"
          >
            <dt className="text-body-sm text-fg-secondary">{row.label}</dt>
            <dd className="text-right text-body-sm font-medium text-fg">{row.value}</dd>
          </div>
        ))}
      </dl>
      {problem ? (
        <Alert
          tone={problem === 'other' ? 'danger' : 'warning'}
          title={t('Appeal.errorTitle')}
          isScrolledIntoView
        >
          {t(`Appeal.errors.${problem}`)}
        </Alert>
      ) : null}
      <AppealField
        value={message}
        onChange={(value) => {
          setMessage(value);
          if (isTooShort && isAppealReady(value)) setIsTooShort(false);
        }}
        isTooShort={isTooShort}
        disabled={send.isPending}
      />
      <Button type="submit" fullWidth isLoading={send.isPending} loadingLabel={t('Appeal.sending')}>
        {t('Appeal.send')}
      </Button>
      <p className="text-center text-body-sm text-fg-tertiary">
        {t.rich('Public.questions', {
          email: decision.supportEmail,
          link: (chunks) => (
            <a
              href={`mailto:${decision.supportEmail}`}
              className="font-medium text-link hover:underline"
            >
              {chunks}
            </a>
          ),
        })}
      </p>
    </form>
  );
}
