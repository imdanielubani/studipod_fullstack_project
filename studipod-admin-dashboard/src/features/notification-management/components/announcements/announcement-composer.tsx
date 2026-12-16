'use client';

import { Check, Clock, Send, Users } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { SettingsCard } from '@/features/email-settings/components/email-ui';
import { TextAreaField } from '@/features/examination-management/components/shared/controls';
import { cn } from '@/lib/utils';

import { ANNOUNCEMENT_LIMITS } from '../../api/contract';
import {
  audienceLine,
  counterLine,
  draftProblems,
  hasProblems,
  waitLine,
  type AnnouncementDraft,
  type DraftProblems,
} from '../../lib/announcements';
import { AnnouncementPreview } from './announcement-preview';

type ComposerProps = {
  draft: AnnouncementDraft;
  onChange: (draft: AnnouncementDraft) => void;
  /** Problems the API reported for the words just sent. */
  serverProblems: DraftProblems;
  /** Show the field problems (after the first try to send). */
  showProblems: boolean;
  audience: number;
  pushAvailable: boolean;
  /** Set while another announcement can't be sent yet. */
  waitUntil: string | null;
  onReview: () => void;
};

/** Title, message, channels and a live preview; "Review and send" opens the confirm step. */
export function AnnouncementComposer({
  draft,
  onChange,
  serverProblems,
  showProblems,
  audience,
  pushAvailable,
  waitUntil,
  onReview,
}: ComposerProps) {
  const local = draftProblems(draft);
  const problems: DraftProblems = { ...(showProblems ? local : {}), ...serverProblems };
  const set = (patch: Partial<AnnouncementDraft>) => onChange({ ...draft, ...patch });
  const isPushOn = draft.push && pushAvailable;

  return (
    <SettingsCard
      title="New announcement"
      subtitle="Sent once to every active candidate. Keep it short: the same words go to every channel."
      index={1}
    >
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div className="flex min-w-0 flex-col gap-5">
          <TextField
            label="Title"
            value={draft.title}
            maxLength={ANNOUNCEMENT_LIMITS.title * 2}
            placeholder="New: study groups"
            onChange={(event) => set({ title: event.target.value })}
            error={problems.title}
            helper={counterLine(draft.title, ANNOUNCEMENT_LIMITS.title)}
          />
          <TextAreaField
            label="Message"
            value={draft.body}
            rows={3}
            maxLength={ANNOUNCEMENT_LIMITS.body * 2}
            placeholder="Create a study group for your exam and invite your partners."
            onChange={(event) => set({ body: event.target.value })}
            error={problems.body}
            helper={counterLine(draft.body, ANNOUNCEMENT_LIMITS.body)}
          />
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-body-md font-medium text-fg">Send it as</legend>
            <ChannelOption
              label="In-app notification"
              detail="Always on: everyone gets it in the bell and on their Notifications page."
              isChecked
              isDisabled
            />
            <ChannelOption
              label="Push notification"
              detail={
                pushAvailable
                  ? 'To phones and browsers where people turned push on.'
                  : 'Push isn’t set up on StudiPod yet, so it can’t be chosen.'
              }
              isChecked={isPushOn}
              isDisabled={!pushAvailable}
              onToggle={() => set({ push: !draft.push })}
            />
            <ChannelOption
              label="Email"
              detail="To each person’s email address, with the title as the subject."
              isChecked={draft.email}
              onToggle={() => set({ email: !draft.email })}
            />
          </fieldset>
        </div>
        <AnnouncementPreview
          title={draft.title}
          body={draft.body}
          push={isPushOn}
          email={draft.email}
        />
      </div>
      <div className="flex flex-col gap-4 border-t border-line pt-4 md:flex-row md:items-center md:justify-between">
        <p className="flex items-start gap-2 text-body-sm text-fg-secondary md:max-w-[44rem]">
          <Users aria-hidden className="mt-0.5 size-4 shrink-0 text-icon-brand" />
          <span>{audienceLine(audience)}</span>
        </p>
        <div className="flex flex-col gap-2 md:items-end">
          <Button
            onClick={onReview}
            disabled={waitUntil !== null || (showProblems && hasProblems(local))}
            className="max-md:w-full"
          >
            <Send aria-hidden className="size-4" />
            Review and send
          </Button>
        </div>
      </div>
      {waitUntil ? (
        <p
          role="status"
          className="flex animate-in items-start gap-2 rounded-lg bg-warning-bg px-3.5 py-2.5 text-body-sm text-fg duration-300 ease-ui-out fade-in-0"
        >
          <Clock aria-hidden className="mt-0.5 size-4 shrink-0 text-icon-warning" />
          {waitLine(waitUntil)}
        </p>
      ) : null}
    </SettingsCard>
  );
}

function ChannelOption({
  label,
  detail,
  isChecked,
  isDisabled = false,
  onToggle,
}: {
  label: string;
  detail: ReactNode;
  isChecked: boolean;
  isDisabled?: boolean;
  onToggle?: () => void;
}) {
  return (
    <label
      className={cn(
        'flex items-start gap-3 rounded-lg border px-3.5 py-3 transition-colors',
        isChecked ? 'border-focus bg-brand-soft/60' : 'border-line hover:bg-canvas',
        isDisabled && 'cursor-not-allowed',
      )}
    >
      <input
        type="checkbox"
        className="peer sr-only"
        checked={isChecked}
        disabled={isDisabled}
        onChange={() => onToggle?.()}
      />
      <span
        aria-hidden
        className={cn(
          'mt-0.5 grid size-[18px] shrink-0 place-items-center rounded border transition-colors peer-focus-visible:shadow-focus',
          isChecked ? 'border-action bg-action text-on-brand' : 'border-line-strong bg-surface',
          isDisabled && 'opacity-60',
        )}
      >
        {isChecked ? <Check className="size-3" strokeWidth={3} /> : null}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-body-sm font-medium text-fg">{label}</span>
        <span className="text-caption text-fg-secondary">{detail}</span>
      </span>
    </label>
  );
}
