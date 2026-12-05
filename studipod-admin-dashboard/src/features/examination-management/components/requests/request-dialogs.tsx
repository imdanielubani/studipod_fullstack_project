'use client';

import { Link2, Plus, X } from 'lucide-react';
import { useState } from 'react';

import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';

import {
  CATALOGUE_LIMITS,
  DECLINE_REASONS,
  type CatalogueCountry,
  type CatalogueExam,
  type CatalogueProfession,
  type CatalogueRequest,
  type DeclineReason,
  type ProfessionGroup,
} from '../../api/contract';
import { useAddRequest, useDeclineRequest, useMatchRequest } from '../../api/queries';
import {
  fieldErrorsFrom,
  isAlreadyResolved,
  notifyCatalogueFailure,
  type FieldErrors,
} from '../../lib/errors';
import {
  countryInSentence,
  declineReasonLabel,
  formatDay,
  formatRecentInSentence,
  isPhoneScreen,
  plural,
} from '../../lib/format';
import { SelectField, SwitchField, TextAreaField } from '../shared/controls';
import { DialogFrame, EffectList, FormFooter, SummaryBox } from '../shared/dialogs';
import { ByScreen } from '../shared/states';

type BaseProps = { request: CatalogueRequest; onClose: () => void };

function askedSummary(request: CatalogueRequest) {
  return (
    <SummaryBox
      title={`Asked by ${plural(request.askedCount, 'candidate')}`}
      lines={[
        `First asked ${formatDay(request.firstAskedAt)}`,
        `Last asked ${formatRecentInSentence(request.lastAskedAt)}`,
      ]}
      phoneLines={1}
    />
  );
}

/** "12 candidates were emailed." */
const emailed = (request: CatalogueRequest) =>
  `${plural(request.askedCount, 'candidate')} ${request.askedCount === 1 ? 'was' : 'were'} emailed.`;

const emailLabel = (request: CatalogueRequest) =>
  request.askedCount === 1
    ? 'Email the candidate'
    : `Email the ${plural(request.askedCount, 'candidate')}`;

/** Handles a failure: fields go to the form; a request someone else resolved closes the dialog. */
function handleFailure(
  error: unknown,
  setErrors: (errors: FieldErrors) => void,
  onClose: () => void,
) {
  const fieldErrors = fieldErrorsFrom(error);
  if (fieldErrors) {
    setErrors(fieldErrors);
    return;
  }
  notifyCatalogueFailure(error);
  if (isAlreadyResolved(error)) onClose();
}

/** Add a requested exam (in a country) or profession (in a group) to the catalogue. */
export function AddRequestDialog({
  request,
  onClose,
  countries,
  groups,
}: BaseProps & {
  countries: ReadonlyArray<CatalogueCountry>;
  groups: ReadonlyArray<ProfessionGroup>;
}) {
  const add = useAddRequest();
  const isExam = request.type === 'exam';
  const [name, setName] = useState(request.name);
  const [countryCode, setCountryCode] = useState(request.countryCode ?? '');
  // Exams start in the category they were asked under; professions must choose a group.
  const [groupId, setGroupId] = useState(isExam ? (request.groupId ?? '') : '');
  const [shouldNotify, setShouldNotify] = useState(true);
  const [errors, setErrors] = useState<FieldErrors>({});

  const submit = async () => {
    const trimmed = name.trim().replace(/\s+/g, ' ');
    const problems: Record<string, string> = {};
    if (!trimmed) problems.name = `Enter the ${isExam ? 'exam' : 'profession'} name.`;
    if (isExam && !countryCode) problems.countryCode = 'Choose the country this exam belongs to.';
    if (!isExam && !groupId) problems.groupId = 'Choose the group it belongs to.';
    setErrors(problems);
    if (Object.keys(problems).length > 0) return;
    try {
      await add.mutateAsync({
        id: request.id,
        name: trimmed,
        notify: shouldNotify,
        ...(isExam ? { countryCode, groupId: groupId || null } : { groupId }),
      });
      const country = countries.find((c) => c.code === countryCode)?.name ?? countryCode;
      const where = isExam
        ? `It’s live in ${countryInSentence(country)}.`
        : 'It’s live for everyone.';
      notify.success({
        id: 'request-added',
        title: `${trimmed} added`,
        description: !shouldNotify
          ? where
          : isPhoneScreen()
            ? emailed(request)
            : `${where} ${emailed(request)}`,
      });
      onClose();
    } catch (error: unknown) {
      handleFailure(error, setErrors, onClose);
    }
  };

  return (
    <DialogFrame
      open
      onClose={onClose}
      icon={Plus}
      title={
        isExam ? (
          <ByScreen
            phone={`Add ${request.name}`}
          >{`Add ${request.name} to the catalogue`}</ByScreen>
        ) : (
          `Add ${request.name} to professions`
        )
      }
      description={
        isExam ? (
          <ByScreen phone="It’s added exactly as you type it.">
            Check the spelling and country — it’s added exactly as you type it.
          </ByScreen>
        ) : (
          'Check the spelling and pick its group.'
        )
      }
      onSubmit={() => void submit()}
      footer={
        <FormFooter
          onCancel={onClose}
          submitLabel={isExam ? 'Add exam' : 'Add profession'}
          pendingLabel="Adding…"
          isPending={add.isPending}
        />
      }
    >
      {askedSummary(request)}
      <TextField
        label={isExam ? 'Exam name' : 'Profession name'}
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={CATALOGUE_LIMITS.name}
        error={errors.name}
      />
      {isExam ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Country"
            value={countryCode}
            onChange={setCountryCode}
            placeholder="Choose a country"
            options={[...countries]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((c) => ({ value: c.code, label: c.name }))}
            error={errors.countryCode}
          />
          <SelectField
            label="Category"
            value={groupId}
            onChange={setGroupId}
            options={[
              { value: '', label: 'No category' },
              ...groups.map((g) => ({ value: g.id, label: g.name })),
            ]}
            helper={
              request.groupName ? `Asked under ${request.groupName}.` : 'The Exam directory filter.'
            }
            error={errors.groupId}
          />
        </div>
      ) : (
        <SelectField
          label="Group"
          value={groupId}
          onChange={setGroupId}
          placeholder="Choose a group"
          options={groups.map((g) => ({ value: g.id, label: g.name }))}
          error={errors.groupId}
        />
      )}
      <SwitchField
        checked={shouldNotify}
        onChange={setShouldNotify}
        label={emailLabel(request)}
        description={
          isExam ? (
            <ByScreen phone="They can choose it straight away.">
              They’re told it’s added and can choose it straight away.
            </ByScreen>
          ) : (
            'They’re told it’s added and can pick it in Settings.'
          )
        }
      />
    </DialogFrame>
  );
}

/** The request is another name for something already listed. */
export function MatchRequestDialog({
  request,
  onClose,
  exams,
  professions,
}: BaseProps & {
  exams: ReadonlyArray<CatalogueExam>;
  professions: ReadonlyArray<CatalogueProfession>;
}) {
  const match = useMatchRequest();
  const isExam = request.type === 'exam';
  const [itemId, setItemId] = useState('');
  const [shouldNotify, setShouldNotify] = useState(true);
  const [errors, setErrors] = useState<FieldErrors>({});
  const kind = isExam ? 'exam' : 'profession';

  const options = isExam
    ? [...exams]
        // Exams in the requested country first.
        .sort(
          (a, b) =>
            Number(b.countryCode === request.countryCode) -
              Number(a.countryCode === request.countryCode) || a.name.localeCompare(b.name),
        )
        .map((exam) => ({ value: exam.id, label: `${exam.name} · ${exam.countryName}` }))
    : [...professions]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((p) => ({ value: p.id, label: p.name }));
  const chosen = options.find((option) => option.value === itemId);
  const chosenName = chosen ? chosen.label.split(' · ')[0] : `the ${kind} you choose`;

  const submit = async () => {
    if (!itemId) {
      setErrors({ itemId: `Choose the ${kind} this request is another name for.` });
      return;
    }
    try {
      await match.mutateAsync({ id: request.id, itemId, notify: shouldNotify });
      const has = `${plural(request.askedCount, 'candidate')} ${request.askedCount === 1 ? 'has' : 'have'} it on their profile`;
      notify.success({
        id: 'request-matched',
        title: `Matched to ${chosenName}`,
        description: shouldNotify
          ? `${has} and ${request.askedCount === 1 ? 'was' : 'were'} emailed.`
          : `${has}.`,
      });
      onClose();
    } catch (error: unknown) {
      handleFailure(error, setErrors, onClose);
    }
  };

  return (
    <DialogFrame
      open
      onClose={onClose}
      icon={Link2}
      title={`Match ${request.name} to ${isExam ? 'an exam' : 'a profession'} you have`}
      description="Use this when the request is another name for something already in the list."
      onSubmit={() => void submit()}
      footer={
        <FormFooter
          onCancel={onClose}
          submitLabel="Match"
          pendingLabel="Matching…"
          isPending={match.isPending}
        />
      }
    >
      {askedSummary(request)}
      <SelectField
        label={isExam ? 'Existing exam' : 'Existing profession'}
        value={itemId}
        onChange={(value) => {
          setItemId(value);
          setErrors({});
        }}
        placeholder={`Choose ${isExam ? 'an exam' : 'a profession'}`}
        options={options}
        helper={`Choose from all ${plural(options.length, kind)}`}
        error={errors.itemId}
      />
      <EffectList
        title="What will happen"
        items={[
          `The ${plural(request.askedCount, 'candidate')} get ${chosenName} on their profile`,
          `Future searches for “${request.name}” find ${chosenName}`,
        ]}
      />
      <SwitchField
        checked={shouldNotify}
        onChange={setShouldNotify}
        label={emailLabel(request)}
        description={`They’re told which ${kind} was added for them.`}
      />
    </DialogFrame>
  );
}

/** Decline with a reason candidates see. */
export function DeclineRequestDialog({ request, onClose }: BaseProps) {
  const decline = useDeclineRequest();
  const [reason, setReason] = useState<DeclineReason | ''>('');
  const [message, setMessage] = useState('');
  const [shouldNotify, setShouldNotify] = useState(true);
  const [errors, setErrors] = useState<FieldErrors>({});

  const submit = async () => {
    if (!reason) {
      setErrors({ reason: 'Choose a reason. It’s shown to the candidates.' });
      return;
    }
    try {
      const trimmed = message.trim();
      await decline.mutateAsync({
        id: request.id,
        reason,
        notify: shouldNotify,
        ...(trimmed ? { message: trimmed } : {}),
      });
      notify.success({
        id: 'request-declined',
        title: `${request.name} declined`,
        description: shouldNotify
          ? `${emailed(request)} It’s in the Declined tab.`
          : 'It’s in the Declined tab.',
      });
      onClose();
    } catch (error: unknown) {
      handleFailure(error, setErrors, onClose);
    }
  };

  return (
    <DialogFrame
      open
      onClose={onClose}
      icon={X}
      tone="danger"
      title={`Decline ${request.name}?`}
      description="It moves to Declined. You can still add it later."
      onSubmit={() => void submit()}
      footer={
        <FormFooter
          onCancel={onClose}
          submitLabel="Decline"
          pendingLabel="Declining…"
          isPending={decline.isPending}
          isDestructive
        />
      }
    >
      <SelectField
        label="Reason"
        value={reason}
        onChange={(value) => {
          setReason(value as DeclineReason);
          setErrors({});
        }}
        placeholder="Choose a reason"
        options={DECLINE_REASONS.map((value) => ({
          value,
          label: declineReasonLabel(value, request.type),
        }))}
        error={errors.reason}
      />
      <TextAreaField
        label="Message to candidates (optional)"
        placeholder={
          reason === 'not-supported' && request.type === 'exam'
            ? 'StudiPod focuses on professional licensing exams for now. We’ll let you know if this changes.'
            : undefined
        }
        value={message}
        onChange={(event) => setMessage(event.target.value)}
        maxLength={CATALOGUE_LIMITS.declineMessage}
        helper="Added to the email. Don’t include personal details."
      />
      <SwitchField
        checked={shouldNotify}
        onChange={setShouldNotify}
        label={emailLabel(request)}
        description="Without an email, they only see it in their request history."
      />
    </DialogFrame>
  );
}
