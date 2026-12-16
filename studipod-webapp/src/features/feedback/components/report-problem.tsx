'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Avatar } from '@/features/app-shell/components/avatar';
import { FieldMessage } from '@/components/ui/field-message';
import { ShellIcon } from '@/components/ui/icon';
import { TEXTAREA } from '@/features/matching/components/partner-bits';
import { toneFor } from '@/features/sessions/lib/session-mapper';
import { cn } from '@/lib/utilities/cn';

import type { FeedbackPartner, FeedbackReportReason } from '../api/contract';

export type ReportDraft = {
  isOpen: boolean;
  userId: string | null;
  reason: FeedbackReportReason | null;
  details: string;
};

export const CLOSED_REPORT: ReportDraft = {
  isOpen: false,
  userId: null,
  reason: null,
  details: '',
};

export type ReportErrors = {
  reportUser?: string;
  reportReason?: string;
  reportDetails?: string;
};

type ReportProblemProps = {
  partners: readonly FeedbackPartner[];
  reasons: readonly FeedbackReportReason[];
  detailsMax: number;
  draft: ReportDraft;
  onChange: (draft: ReportDraft) => void;
  errors: ReportErrors;
  /** A report already went with this feedback: only one is allowed. */
  isAlreadyReported: boolean;
};

const OPTION = cn(
  'flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-body-sm text-fg md:min-h-10',
  'transition-[border-color,background-color] duration-150 ease-out has-focus-visible:shadow-focus',
);

/**
 * "Report a problem": a secondary, collapsed part of the form. Opened, it asks who (when
 * more than one person took part), what the problem is (the reasons from Find partners) and
 * optional details, and says the report goes to the StudiPod team in confidence.
 */
export function ReportProblem({
  partners,
  reasons,
  detailsMax,
  draft,
  onChange,
  errors,
  isAlreadyReported,
}: ReportProblemProps) {
  const t = useTranslations('Feedback.report');
  const regionId = useId();

  if (isAlreadyReported) {
    return (
      <p className="flex items-start gap-2 rounded-xl bg-subtle px-4 py-3 text-body-sm text-fg-secondary">
        <ShellIcon name="check-circle" size={16} className="mt-0.5 text-icon-success" />
        {t('already')}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        aria-expanded={draft.isOpen}
        aria-controls={regionId}
        onClick={() => onChange(draft.isOpen ? CLOSED_REPORT : { ...draft, isOpen: true })}
        className={cn(
          'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-3 text-left',
          'transition-[background-color,border-color] duration-150 ease-out hover:bg-subtle',
          'focus-visible:shadow-focus focus-visible:outline-none',
          draft.isOpen && 'border-line-strong',
        )}
      >
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-full bg-danger-bg text-icon-danger"
        >
          <ShellIcon name="alert" size={18} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-body-md font-medium text-fg">{t('open')}</span>
          <span className="text-caption text-fg-tertiary">{t('openHint')}</span>
        </span>
        <ShellIcon
          name="chev"
          size={16}
          className={cn(
            'text-icon transition-transform duration-200 ease-out motion-reduce:transition-none',
            draft.isOpen && 'rotate-180',
          )}
        />
      </button>
      {draft.isOpen ? (
        <ReportFields
          id={regionId}
          partners={partners}
          reasons={reasons}
          detailsMax={detailsMax}
          draft={draft}
          onChange={onChange}
          errors={errors}
        />
      ) : null}
    </div>
  );
}

function ReportFields({
  id,
  partners,
  reasons,
  detailsMax,
  draft,
  onChange,
  errors,
}: Omit<ReportProblemProps, 'isAlreadyReported'> & { id: string }) {
  const t = useTranslations('Feedback.report');
  const tPartners = useTranslations('Partners.report');
  const whoId = useId();
  const reasonId = useId();
  const detailsId = useId();
  const detailsCountId = useId();
  const [only] = partners;
  const chosen = partners.find((partner) => partner.id === draft.userId) ?? only;

  return (
    <div
      id={id}
      role="group"
      aria-label={t('title')}
      className="flex animate-enter flex-col gap-4 rounded-xl border border-line bg-canvas p-4 md:p-5"
    >
      {partners.length > 1 ? (
        <fieldset
          data-field="reportUser"
          aria-labelledby={whoId}
          aria-invalid={errors.reportUser ? true : undefined}
          className="flex flex-col gap-2"
        >
          <legend id={whoId} className="mb-2 text-body-md font-medium text-fg">
            {t('who')}
          </legend>
          {partners.map((partner) => (
            <label
              key={partner.id}
              className={cn(
                OPTION,
                draft.userId === partner.id
                  ? 'border-focus bg-brand-soft'
                  : 'border-line bg-surface hover:border-line-strong',
                errors.reportUser && !draft.userId && 'border-danger',
              )}
            >
              <input
                type="radio"
                name={`${id}-who`}
                checked={draft.userId === partner.id}
                onChange={() => onChange({ ...draft, userId: partner.id })}
                className="size-4 shrink-0 cursor-pointer accent-action-primary"
              />
              <Avatar
                initials={partner.initials}
                photoUrl={partner.avatarUrl}
                tone={toneFor(partner.id)}
                size={28}
              />
              {partner.fullName}
            </label>
          ))}
          {errors.reportUser ? <FieldMessage>{errors.reportUser}</FieldMessage> : null}
        </fieldset>
      ) : only ? (
        <p className="flex items-center gap-2 text-body-md font-medium text-fg">
          <Avatar
            initials={only.initials}
            photoUrl={only.avatarUrl}
            tone={toneFor(only.id)}
            size={28}
          />
          {t('about', { name: only.fullName })}
        </p>
      ) : null}

      <fieldset
        data-field="reportReason"
        aria-labelledby={reasonId}
        aria-invalid={errors.reportReason ? true : undefined}
        className="flex flex-col gap-2"
      >
        <legend id={reasonId} className="mb-2 text-body-md font-medium text-fg">
          {tPartners('reason')}
        </legend>
        <div className="grid gap-2 md:grid-cols-2">
          {reasons.map((reason) => (
            <label
              key={reason}
              className={cn(
                OPTION,
                draft.reason === reason
                  ? 'border-focus bg-brand-soft'
                  : 'border-line bg-surface hover:border-line-strong',
                errors.reportReason && !draft.reason && 'border-danger',
              )}
            >
              <input
                type="radio"
                name={`${id}-reason`}
                value={reason}
                checked={draft.reason === reason}
                onChange={() => onChange({ ...draft, reason })}
                className="size-4 shrink-0 cursor-pointer accent-action-primary"
              />
              {tPartners(`reasons.${reason}`)}
            </label>
          ))}
        </div>
        {errors.reportReason ? <FieldMessage>{errors.reportReason}</FieldMessage> : null}
      </fieldset>

      <div className="flex flex-col gap-2">
        <label htmlFor={detailsId} className="text-body-md font-medium text-fg">
          {tPartners('details')}
        </label>
        <textarea
          data-field="reportDetails"
          id={detailsId}
          value={draft.details}
          maxLength={detailsMax}
          aria-describedby={detailsCountId}
          aria-invalid={errors.reportDetails ? true : undefined}
          onChange={(event) => onChange({ ...draft, details: event.target.value })}
          placeholder={tPartners('detailsPlaceholder')}
          className={cn(TEXTAREA, 'h-[88px]', errors.reportDetails && 'border-danger')}
        />
        <span id={detailsCountId} className="self-end text-caption text-fg-tertiary">
          {t('detailsCount', { count: draft.details.length, max: detailsMax })}
        </span>
        {errors.reportDetails ? <FieldMessage>{errors.reportDetails}</FieldMessage> : null}
      </div>

      <p className="flex items-start gap-2 text-caption text-fg-secondary">
        <ShellIcon name="info" size={14} className="mt-0.5 text-icon" />
        {partners.length > 1 ? t('noteMany') : t('noteOne', { name: chosen?.fullName ?? '' })}
      </p>
      <button
        type="button"
        onClick={() => onChange(CLOSED_REPORT)}
        className="-my-1 cursor-pointer self-start rounded-sm py-1 text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
      >
        {t('cancel')}
      </button>
    </div>
  );
}
