'use client';

import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';

import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';

import {
  CATALOGUE_LIMITS,
  type CatalogueProfession,
  type EducationLevel,
  type ProfessionGroup,
} from '../../api/contract';
import {
  useCreateLevel,
  useCreateProfession,
  useRequests,
  useUpdateLevel,
  useUpdateProfession,
} from '../../api/queries';
import { fieldErrorsFrom, notifyCatalogueFailure, type FieldErrors } from '../../lib/errors';
import { isPhoneScreen, plural } from '../../lib/format';
import { SelectField, SwitchField } from '../shared/controls';
import { DialogFrame, EffectList, FormFooter } from '../shared/dialogs';
import { ByScreen } from '../shared/states';

const clean = (value: string) => value.trim().replace(/\s+/g, ' ');

/** Removes one field's error once the administrator changes that field. */
const without =
  (field: string) =>
  (errors: FieldErrors): FieldErrors =>
    Object.fromEntries(Object.entries(errors).filter(([key]) => key !== field));

type ProfessionDialogProps = {
  open: boolean;
  onClose: () => void;
  profession?: CatalogueProfession;
  groups: ReadonlyArray<ProfessionGroup>;
};

/** Add a profession, or rename it and move it to another group. */
export function ProfessionFormDialog(props: ProfessionDialogProps) {
  return <ProfessionForm {...props} key={props.profession?.id ?? 'new'} />;
}

function ProfessionForm({ open, onClose, profession, groups }: ProfessionDialogProps) {
  const create = useCreateProfession();
  const update = useUpdateProfession();
  const waiting = useRequests('waiting');
  const [name, setName] = useState(profession?.name ?? '');
  const [groupId, setGroupId] = useState(profession?.groupId ?? '');
  const [popular, setPopular] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});

  const close = () => {
    setErrors({});
    if (!profession) {
      setName('');
      setGroupId('');
      setPopular(false);
    }
    onClose();
  };

  const submit = async () => {
    const trimmed = clean(name);
    const problems: Record<string, string> = {};
    if (!trimmed) problems.name = 'Enter the profession name.';
    if (!groupId) problems.groupId = 'Choose a group.';
    setErrors(problems);
    if (Object.keys(problems).length > 0) return;
    try {
      if (profession) {
        await update.mutateAsync({
          id: profession.id,
          ...(trimmed !== profession.name ? { name: trimmed } : {}),
          ...(groupId !== profession.groupId ? { groupId } : {}),
        });
        notify.success({
          id: 'profession-saved',
          title: 'Changes saved',
          description:
            profession.candidates > 0
              ? `${trimmed} is updated for ${plural(profession.candidates, 'candidate')}.`
              : `${trimmed} is updated.`,
        });
      } else {
        await create.mutateAsync({ name: trimmed, groupId, popular });
        // Candidates who asked for it in onboarding can pick it now.
        const asked =
          (waiting.data ?? []).find(
            (r) => r.type === 'profession' && r.name.toLowerCase() === trimmed.toLowerCase(),
          )?.askedCount ?? 0;
        const who = isPhoneScreen()
          ? `${plural(asked, 'candidate')} can pick it now.`
          : `The ${plural(asked, 'candidate')} who asked can pick it now.`;
        notify.success({
          id: 'profession-added',
          title: 'Profession added',
          description: asked > 0 ? `${trimmed} is live. ${who}` : `${trimmed} is live.`,
        });
      }
      close();
    } catch (error: unknown) {
      const fieldErrors = fieldErrorsFrom(error);
      if (fieldErrors) setErrors(fieldErrors);
      else notifyCatalogueFailure(error);
    }
  };

  return (
    <DialogFrame
      open={open}
      onClose={close}
      icon={profession ? Pencil : Plus}
      title={profession ? `Edit ${profession.name}` : 'Add a profession'}
      description={
        profession ? (
          'Fix the name or move it to another group.'
        ) : (
          <ByScreen phone="Popular ones show before candidates search.">
            Candidates search all professions; popular ones show first.
          </ByScreen>
        )
      }
      onSubmit={() => void submit()}
      footer={
        <FormFooter
          onCancel={close}
          submitLabel={profession ? 'Save changes' : 'Add profession'}
          pendingLabel={profession ? 'Saving…' : 'Adding…'}
          isPending={create.isPending || update.isPending}
        />
      }
    >
      <TextField
        label="Profession name"
        value={name}
        onChange={(event) => {
          setName(event.target.value);
          setErrors(without('name'));
        }}
        maxLength={CATALOGUE_LIMITS.name}
        placeholder="e.g. Radiographer"
        error={errors.name}
      />
      <SelectField
        label="Group"
        value={groupId}
        onChange={(id) => {
          setGroupId(id);
          setErrors(without('groupId'));
        }}
        placeholder="Choose a group"
        options={groups.map((group) => ({ value: group.id, label: group.name }))}
        error={errors.groupId}
      />
      {profession ? (
        profession.candidates > 0 ? (
          <EffectList
            title="Who this affects"
            tone="warning"
            items={[
              `${plural(profession.candidates, 'candidate')} ${profession.candidates === 1 ? 'has' : 'have'} this profession`,
              'They see the new name straight away',
            ]}
          />
        ) : null
      ) : (
        <SwitchField
          checked={popular}
          onChange={setPopular}
          label="Show in the popular list"
          description={
            <ByScreen phone="The first list candidates see.">
              The first list candidates see before they search.
            </ByScreen>
          }
        />
      )}
    </DialogFrame>
  );
}

type LevelDialogProps = { open: boolean; onClose: () => void; level?: EducationLevel };

/** Add an education level, or edit its names and hint. */
export function LevelFormDialog(props: LevelDialogProps) {
  return <LevelForm {...props} key={props.level?.id ?? 'new'} />;
}

function LevelForm({ open, onClose, level }: LevelDialogProps) {
  const create = useCreateLevel();
  const update = useUpdateLevel();
  const [name, setName] = useState(level?.name ?? '');
  const [shortName, setShortName] = useState(level?.shortName ?? '');
  const [hint, setHint] = useState(level?.hint ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});

  const close = () => {
    setErrors({});
    if (!level) {
      setName('');
      setShortName('');
      setHint('');
    }
    onClose();
  };

  const submit = async () => {
    const input = { name: clean(name), shortName: clean(shortName), hint: clean(hint) || null };
    const problems: Record<string, string> = {};
    if (!input.name) problems.name = 'Enter the level as candidates see it.';
    if (!input.shortName) problems.shortName = 'Enter a short name for summaries.';
    setErrors(problems);
    if (Object.keys(problems).length > 0) return;
    try {
      if (level) {
        await update.mutateAsync({ id: level.id, ...input, hint: input.hint ?? '' });
        notify.success({
          id: 'level-saved',
          title: 'Changes saved',
          description:
            level.candidates > 0
              ? `${input.name} is updated for ${plural(level.candidates, 'candidate')}.`
              : `${input.name} is updated.`,
        });
      } else {
        await create.mutateAsync(input);
        notify.success({
          id: 'level-added',
          title: 'Level added',
          description: `${input.name} is at the end of the list.`,
        });
      }
      close();
    } catch (error: unknown) {
      const fieldErrors = fieldErrorsFrom(error);
      if (fieldErrors) setErrors(fieldErrors);
      else notifyCatalogueFailure(error);
    }
  };

  return (
    <DialogFrame
      open={open}
      onClose={close}
      icon={level ? Pencil : Plus}
      title={level ? `Edit ${level.name}` : 'Add an education level'}
      description={
        level
          ? 'The short name shows in candidate summaries and profiles.'
          : 'New levels go to the end of the list. Drag to move them.'
      }
      onSubmit={() => void submit()}
      footer={
        <FormFooter
          onCancel={close}
          submitLabel={level ? 'Save changes' : 'Add level'}
          pendingLabel={level ? 'Saving…' : 'Adding…'}
          isPending={create.isPending || update.isPending}
        />
      }
    >
      <TextField
        label="Level name"
        value={name}
        onChange={(event) => {
          setName(event.target.value);
          setErrors(without('name'));
        }}
        maxLength={CATALOGUE_LIMITS.name}
        placeholder="e.g. Foundation degree or HND"
        error={errors.name}
      />
      {/* Short name and hint sit side by side from 640px, as designed. */}
      <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
        <TextField
          label="Short name in summaries"
          value={shortName}
          onChange={(event) => {
            setShortName(event.target.value);
            setErrors(without('shortName'));
          }}
          maxLength={CATALOGUE_LIMITS.shortName}
          placeholder="e.g. Foundation degree"
          error={errors.shortName}
        />
        <TextField
          label="Hint (optional)"
          value={hint}
          onChange={(event) => {
            setHint(event.target.value);
            setErrors(without('hint'));
          }}
          maxLength={CATALOGUE_LIMITS.hint}
          placeholder={level ? 'e.g. IB diploma' : 'e.g. HND, associate degree'}
          error={errors.hint}
        />
      </div>
      {level && level.candidates > 0 ? (
        <EffectList
          title="Who this affects"
          tone="warning"
          items={[
            `${plural(level.candidates, 'candidate')} ${level.candidates === 1 ? 'has' : 'have'} this level`,
            'They see the new name straight away',
          ]}
        />
      ) : null}
    </DialogFrame>
  );
}
