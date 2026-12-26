'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { FieldMessage } from '@/components/ui/field-message';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { isApiError } from '@/lib/api/api-error';
import { cn } from '@/lib/utilities/cn';

import { loadSupportApi, type SupportContact } from '../../api';

import {
  MESSAGE_MAX,
  SUBJECT_MAX,
  SUPPORT_TOPICS,
  type Option,
  type SupportTopic,
} from '../../lib/settings-model';
import { HELP_ROOT } from '../../lib/sections';
import { photoProblem } from '../sections/profile-photo';
import { PhoneTitle, useAccountSummary } from '../settings-frame';
import { Note, SettingsCard, useSettingsToast } from '../settings-ui';
import { MyTickets } from './tickets/my-tickets';
import { formatDatesInText } from '@/lib/utilities/date-text';
import { hasPerson, personOf } from '@/features/sessions/lib/session-model';
import { useSessionsStore } from '@/features/sessions/lib/sessions-store';

type Draft = { topic: SupportTopic; session: string; subject: string; message: string };
const EMPTY: Draft = { topic: 'video', session: 'none', subject: '', message: '' };

/** The sessions it can be about: none, then your upcoming and past sessions, as listed. */
function useRelatedSessions(): readonly Option[] {
  const upcoming = useSessionsStore((state) => state.upcoming);
  const history = useSessionsStore((state) => state.history);
  const sessions = [...upcoming, ...history].map((session) => {
    const partner = hasPerson(session.partnerId) ? personOf(session.partnerId).name : '';
    const what = partner ? `${session.subject} with ${partner}` : session.subject;
    return { id: session.id, label: `${what} · ${session.date}, ${session.start}` };
  });
  return [{ id: 'none', label: '' }, ...sessions];
}

/**
 * Contact support (design "Help — contact support"): topic, an optional related session,
 * subject and message, an optional screenshot and device details. Sending shows the ticket
 * number and returns to Help. My tickets lists what was sent before. A screenshot is attached once the ticket exists; if that
 * fails the message still counts as sent.
 */
export function ContactSupport() {
  const t = useTranslations('Help.Contact');
  const th = useTranslations('Help');
  const tc = useTranslations('Settings.Common');
  const router = useRouter();
  const toast = useSettingsToast();
  const summary = useAccountSummary();
  const titleId = useId();
  const messageId = useId();
  const countId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [fileProblem, setFileProblem] = useState<'type' | 'size' | null>(null);
  const [includeDevice, setIncludeDevice] = useState(true);
  const [hasTried, setHasTried] = useState(false);
  /** Set when a send failed; holds the request reference when there is one. */
  const [failure, setFailure] = useState<{ reference: string | null } | null>(null);
  const isPlus = summary.planId === 'plus';
  const relatedSessions = useRelatedSessions();

  const subjectError = draft.subject.trim() ? null : t('subjectRequired');
  const messageError = draft.message.trim() ? null : t('messageRequired');
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const send = async () => {
    if (isBusy) return;
    setIsBusy(true);
    const related = relatedSessions.find((session) => session.id === draft.session);
    try {
      const api = await loadSupportApi();
      const ticket = await api.createTicket({
        topic: draft.topic,
        subject: draft.subject.trim(),
        message: draft.message.trim(),
        relatedSession: related && related.id !== 'none' ? related.label : undefined,
        includeDeviceDetails: includeDevice,
      });
      let isScreenshotAttached = true;
      if (screenshot) {
        isScreenshotAttached = await api.attachScreenshot(ticket.id, screenshot).then(
          () => true,
          () => false,
        );
      }
      setFailure(null);
      const reply = isPlus
        ? t('sentBodyPlus', { email: summary.email })
        : t('sentBody', { email: summary.email });
      toast(
        'help-sent',
        t('sentTitle', { ticket: ticket.number }),
        isScreenshotAttached ? reply : `${reply} ${t('screenshotFailed')}`,
      );
      router.push(HELP_ROOT);
    } catch (error: unknown) {
      setFailure({ reference: isApiError(error) ? (error.requestId ?? null) : null });
      setIsBusy(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setHasTried(true);
    if (subjectError || messageError) return;
    void send();
  };

  return (
    <div className="flex flex-col gap-4">
      <PhoneTitle title={th('Contact.title')} backHref={HELP_ROOT} />
      {failure ? (
        <div
          role="alert"
          className="flex animate-enter flex-col gap-3 rounded-xl border border-danger-subtle bg-danger-bg px-4 py-3 sm:flex-row sm:items-center"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="text-body-md font-medium text-danger-fg">{t('errorTitle')}</p>
            <p className="text-body-sm text-fg">
              {failure.reference
                ? t('errorBody', { reference: failure.reference })
                : t('errorBodyNoReference')}
            </p>
          </div>
          <Button size="md" onClick={() => void send()} isLoading={isBusy} className="gap-1.5">
            {isBusy ? null : <ShellIcon name="refresh" size={16} />}
            {tc('retry')}
          </Button>
        </div>
      ) : null}

      <SettingsCard
        title={t('title')}
        subtitle={
          isPlus
            ? t('subtitlePlus', { email: summary.email })
            : t('subtitle', { email: summary.email })
        }
        titleId={titleId}
        isPlainOnPhone
      >
        <p className="text-body-sm text-fg-secondary md:hidden">
          {isPlus
            ? t('subtitlePlus', { email: summary.email })
            : t('subtitle', { email: summary.email })}
        </p>
        <form
          noValidate
          aria-labelledby={titleId}
          onSubmit={submit}
          className="flex flex-col gap-4 md:gap-5"
        >
          <div className="flex flex-col gap-4 @md:flex-row">
            <SelectField
              appearance="outline"
              label={t('topic')}
              placeholder={t('topic')}
              sheetTitle={t('topic')}
              closeLabel={tc('close')}
              options={SUPPORT_TOPICS.map((topic) => ({
                value: topic,
                label: t(`topics.${topic}`),
              }))}
              value={draft.topic}
              onChange={(topic) => set('topic', topic as SupportTopic)}
              className="@md:flex-1"
            />
            <SelectField
              appearance="outline"
              label={t('session')}
              placeholder={t('sessionNone')}
              sheetTitle={t('session')}
              closeLabel={tc('close')}
              options={relatedSessions.map((session) => ({
                value: session.id,
                label: session.id === 'none' ? t('sessionNone') : formatDatesInText(session.label),
              }))}
              value={draft.session}
              onChange={(session) => set('session', session)}
              className="@md:flex-1"
            />
          </div>

          <TextField
            appearance="outline"
            label={t('subject')}
            placeholder={t('subjectPlaceholder')}
            maxLength={SUBJECT_MAX}
            value={draft.subject}
            onChange={(event) => set('subject', event.target.value)}
            error={hasTried ? subjectError : null}
            disabled={isBusy}
          />

          <div className="flex flex-col gap-1.5">
            <label htmlFor={messageId} className="text-body-md font-medium text-fg">
              {t('message')}
            </label>
            <textarea
              id={messageId}
              rows={5}
              maxLength={MESSAGE_MAX}
              placeholder={t('messagePlaceholder')}
              value={draft.message}
              disabled={isBusy}
              aria-invalid={hasTried && messageError ? true : undefined}
              aria-describedby={countId}
              onChange={(event) => set('message', event.target.value)}
              className={cn(
                'min-h-[120px] w-full resize-y rounded-md border bg-surface px-4 py-3 text-body-md text-fg outline-none placeholder:text-fg-tertiary',
                'transition-[border-color,box-shadow] duration-150 ease-out',
                hasTried && messageError
                  ? 'border-danger focus:shadow-focus-danger'
                  : 'border-line-strong focus:border-focus focus:shadow-focus',
              )}
            />
            <div className="flex items-start gap-3">
              {hasTried && messageError ? <FieldMessage>{messageError}</FieldMessage> : null}
              <p
                id={countId}
                className="ml-auto shrink-0 text-caption text-fg-tertiary tabular-nums"
              >
                {draft.message.length} / {MESSAGE_MAX}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            {screenshot ? (
              <div className="flex animate-fade-in items-center gap-2 rounded-lg border border-line bg-canvas px-3 py-2 text-body-sm">
                <ShellIcon name="folder" size={16} className="text-icon-strong" />
                <span className="min-w-0 flex-1 truncate text-fg">{screenshot.name}</span>
                <button
                  type="button"
                  onClick={() => setScreenshot(null)}
                  aria-label={t('attachRemove', { name: screenshot.name })}
                  className="grid size-8 cursor-pointer place-items-center rounded-full text-icon hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
                >
                  <ShellIcon name="x" size={14} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={isBusy}
                className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong text-body-sm font-medium text-fg-secondary transition-colors duration-150 ease-out hover:border-focus hover:text-link focus-visible:shadow-focus focus-visible:outline-none"
              >
                <ShellIcon name="plus" size={16} />
                {t('attach')}
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png"
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file) return;
                const problem = photoProblem(file);
                setFileProblem(problem);
                if (!problem) setScreenshot(file);
              }}
            />
            {fileProblem ? (
              <FieldMessage>
                {fileProblem === 'type' ? t('attachType') : t('attachSize')}
              </FieldMessage>
            ) : null}
          </div>

          <Checkbox
            label={t('device')}
            checked={includeDevice}
            onChange={(event) => setIncludeDevice(event.target.checked)}
            disabled={isBusy}
            labelClassName="text-body-sm"
          />

          <div className="flex flex-col-reverse gap-3 md:flex-row md:justify-end">
            <Button
              variant="secondary"
              size="md"
              onClick={() => router.push(HELP_ROOT)}
              disabled={isBusy}
              className="max-md:h-12"
            >
              {tc('cancel')}
            </Button>
            <Button
              type="submit"
              size="md"
              isLoading={isBusy}
              loadingLabel={t('sending')}
              className="max-md:h-12"
            >
              {t('send')}
            </Button>
          </div>
        </form>
      </SettingsCard>

      <MyTickets />

      <OtherWays />

      <Note tone="neutral" icon="info">
        {t('safety')}
      </Note>
    </div>
  );
}

/** The support address and Contact Center number from the email settings, once loaded. */
function useSupportContact(): SupportContact | null {
  const [contact, setContact] = useState<SupportContact | null>(null);
  useEffect(() => {
    let isCurrent = true;
    loadSupportApi()
      .then((api) => api.contactDetails())
      .then(
        (details) => {
          if (isCurrent) setContact(details);
        },
        // Optional extras: the form still works without them.
        () => undefined,
      );
    return () => {
      isCurrent = false;
    };
  }, []);
  return contact;
}

/** "Prefer to talk to us?" with the Contact Center number and support address. Hidden when neither is set. */
function OtherWays() {
  const t = useTranslations('Help.Contact');
  const contact = useSupportContact();
  if (!contact || (!contact.phone && !contact.supportEmail)) return null;
  const link =
    'font-medium text-link underline-offset-2 hover:underline focus-visible:rounded-sm focus-visible:shadow-focus focus-visible:outline-none';
  return (
    <Note tone="brand" icon="help" title={t('otherWaysTitle')}>
      <span className="flex flex-col gap-0.5">
        {contact.phone ? (
          <span>
            {contact.phoneLabel ? `${contact.phoneLabel}: ` : ''}
            <a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`} className={link}>
              {contact.phone}
            </a>
          </span>
        ) : null}
        {contact.supportEmail ? (
          <span>
            {t('otherWaysEmail')}{' '}
            <a href={`mailto:${contact.supportEmail}`} className={link}>
              {contact.supportEmail}
            </a>
          </span>
        ) : null}
      </span>
    </Note>
  );
}
