'use client';

import { Flag } from 'lucide-react';
import { useState } from 'react';

import { SelectField } from '@/features/examination-management/components/shared/controls';

import type { DecisionKind } from '../../api/contract';
import { decisionLabel } from '../../api/store';
import { reportersPhrase } from '../../lib/format';
import { FeedActionDialog, type ActionDialogSpec } from '../feed-dialogs';
import type { ReviewModel } from './review-model';

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const OUTCOMES: Record<DecisionKind, (noun: string) => string> = {
  remove: (noun) => `${capital(noun)} removed`,
  removeAndPause: (noun) => `${capital(noun)} removed and posting paused`,
  hide: (noun) => `${capital(noun)} hidden`,
  dismiss: () => 'Reports dismissed',
};

/** "Post removed. Ifeoma Nwosu and the 3 people who reported it were told." */
export function decisionToast(
  model: ReviewModel,
  decision: DecisionKind,
  tellAuthor: boolean,
): string {
  const reporters = reportersPhrase(model.reports);
  const who = tellAuthor ? `${model.author.fullName} and ${reporters}` : capital(reporters);
  const verb = !tellAuthor && model.reports === 1 ? 'was' : 'were';
  return `${OUTCOMES[decision](model.noun)}. ${who} ${verb} told.`;
}

/** Decide on a reported item: what happens, whether the author is told, and why. */
export function DecideDialog({ model, onClose }: { model: ReviewModel; onClose: () => void }) {
  const [decision, setDecision] = useState<DecisionKind>(model.decisions[0] ?? 'remove');
  const [tell, setTell] = useState<'yes' | 'no'>('yes');
  const tellAuthor = model.asksToTell ? tell === 'yes' : decision !== 'dismiss';

  const extra = (
    <>
      <SelectField
        label="Decision"
        options={model.decisions.map((kind) => ({
          value: kind,
          label: decisionLabel(kind, model.noun),
        }))}
        value={decision}
        onChange={(next) => setDecision(next as DecisionKind)}
      />
      {model.asksToTell ? (
        <SelectField
          label={`Tell ${model.author.fullName}`}
          options={[
            { value: 'yes', label: 'Yes, with the reason' },
            { value: 'no', label: 'No' },
          ]}
          value={tell}
          onChange={(next) => setTell(next === 'no' ? 'no' : 'yes')}
        />
      ) : null}
    </>
  );

  const spec: ActionDialogSpec = {
    icon: Flag,
    tone: 'danger',
    title: `Decide on ${model.number}`,
    description: `${capital(reportersPhrase(model.reports))} ${model.reports === 1 ? 'is' : 'are'} told the outcome, not who made the decision.`,
    extra,
    needsReason: true,
    reasonPlaceholder: 'Why? Name the feed rule if you can.',
    codePhrase: `your decision on ${model.number}`,
    confirmLabel: 'Confirm decision',
    pendingLabel: 'Saving…',
    isDestructive: decision !== 'dismiss',
    change: ({ reason }) => ({
      kind: 'decide',
      area: model.area,
      id: model.id,
      decision,
      tellAuthor,
      reason,
    }),
    toast: () => ({
      title: 'Decision saved',
      description: decisionToast(model, decision, tellAuthor),
    }),
  };

  return <FeedActionDialog spec={spec} onClose={onClose} />;
}
