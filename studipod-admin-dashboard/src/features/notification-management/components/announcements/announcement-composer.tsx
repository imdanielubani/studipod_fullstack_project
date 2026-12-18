'use client';

import { CalendarClock, Clock, Send } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { SettingsCard } from '@/features/email-settings/components/email-ui';
import { TextAreaField } from '@/features/examination-management/components/shared/controls';
import { ANNOUNCEMENT_LIMITS, type AudienceOptions } from '../../api/contract';
import {
  DELIVERY_NOTE,
  counterLine,
  draftProblems,
  hasProblems,
  waitLine,
  type AnnouncementDraft,
  type DraftProblems,
} from '../../lib/announcements';
import {
  AudienceField,
  OptionCard,
  ScheduleField,
  type AudienceCountState,
} from './announcement-fields';
import { AnnouncementPreview } from './announcement-preview';

type ComposerProps = {
  draft: AnnouncementDraft;
  onChange: (draft: AnnouncementDraft) => void;
  /** Problems the API reported for the words just sent. */
  serverProblems: DraftProblems;
  /** Show the field problems (after the first try to send). */
  showProblems: boolean;
  /** Every active candidate. */
  everyone: number;
  audienceOptions: AudienceOptions | undefined;
  reach: AudienceCountState;
  pushAvailable: boolean;
  /** Set while another announcement can't be sent now. */
  waitUntil: string | null;
  now: number;
  onReview: () => void;
};

/**
 * Title, message, channels, audience, when, and a live preview; "Review" opens the confirm
 * step.
 */
export function AnnouncementComposer({
  draft,
  onChange,
  serverProblems,
  showProblems,
  everyone,
  audienceOptions,
  reach,
  pushAvailable,
  waitUntil,
  now,
  onReview,
}: ComposerProps) {
  const local = draftProblems(draft, now);
  const problems: DraftProblems = { ...(showProblems ? local : {}), ...serverProblems };
  const set = (patch: Partial<AnnouncementDraft>) => onChange({ ...draft, ...patch });
  const isPushOn = draft.push && pushAvailable;
  const isLater = draft.sendMode === 'later';
  const isWaiting = waitUntil !== null && !isLater;

  return (
    <SettingsCard
      title="New announcement"
      subtitle="Sent once, now or at a time you choose, to every active candidate or the ones you pick. Keep it short: the same words go to every channel."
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
            <OptionCard
              label="In-app notification"
              detail="Always on: everyone gets it in the bell and on their Notifications page."
              isChecked
              isDisabled
            />
            <OptionCard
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
            <OptionCard
              label="Email"
              detail="To each person’s email address, with the title as the subject."
              isChecked={draft.email}
              onToggle={() => set({ email: !draft.email })}
            />
          </fieldset>
          <AudienceField
            draft={draft}
            set={set}
            options={audienceOptions}
            everyone={everyone}
            reach={reach}
            problems={problems}
          />
          <ScheduleField draft={draft} set={set} problem={problems.schedule} now={now} />
        </div>
        <AnnouncementPreview
          title={draft.title}
          body={draft.body}
          push={isPushOn}
          email={draft.email}
        />
      </div>
      <div className="flex flex-col gap-4 border-t border-line pt-4 md:flex-row md:items-center md:justify-between">
        <p className="text-body-sm text-fg-secondary md:max-w-[44rem]">{DELIVERY_NOTE}</p>
        <div className="flex flex-col gap-2 md:items-end">
          <Button
            onClick={onReview}
            disabled={isWaiting || (showProblems && hasProblems(local))}
            className="max-md:w-full"
          >
            {isLater ? (
              <CalendarClock aria-hidden className="size-4" />
            ) : (
              <Send aria-hidden className="size-4" />
            )}
            {isLater ? 'Review and schedule' : 'Review and send'}
          </Button>
        </div>
      </div>
      {isWaiting && waitUntil ? (
        <p
          role="status"
          className="flex items-start gap-2 rounded-lg bg-warning-bg px-3.5 py-2.5 text-body-sm text-fg motion-safe:animate-in motion-safe:duration-300 motion-safe:ease-ui-out motion-safe:slide-in-from-bottom-1"
        >
          <Clock aria-hidden className="mt-0.5 size-4 shrink-0 text-icon-warning" />
          {waitLine(waitUntil)}
        </p>
      ) : null}
    </SettingsCard>
  );
}
