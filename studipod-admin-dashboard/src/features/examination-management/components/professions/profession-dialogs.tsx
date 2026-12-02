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
  useUpdateLevel,
  useUpdateProfession,
} from '../../api/queries';
import { fieldErrorsFrom, notifyCatalogueFailure, type FieldErrors } from '../../lib/errors';
import { plural } from '../../lib/format';
import { SelectField, SwitchField } from '../shared/controls';
import { DialogFrame, EffectList, FormFooter } from '../shared/dialogs';

const clean = (value: string) => value.trim().replace(/\s+/g, ' ');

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
          description: `Candidates see ${trimmed} straight away.`,
        });
      } else {
        await create.mutateAsync({ name: trimmed, groupId, popular });
        notify.success({
          id: 'profession-added',
          title: 'Profession added',
          description: popular
            ? `${trimmed} shows in the popular list on onboarding step 3.`
            : `Candidates can find ${trimmed} when they search.`,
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
        profession
          ? 'Fix the name or move it to another group.'
          : 'Candidates search all professions; popular ones show first.'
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
        onChange={(event) => setName(event.target.value)}
        maxLength={CATALOGUE_LIMITS.name}
        placeholder="For example, Radiographer"
        error={errors.name}
      />
      <SelectField
        label="Group"
        value={groupId}
        onChange={setGroupId}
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
          description="The first list candidates see before they search."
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
          description: `Candidates see ${input.name} straight away.`,
        });
      } else {
        await create.mutateAsync(input);
        notify.success({
          id: 'level-added',
          title: 'Education level added',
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
        label="Level"
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={CATALOGUE_LIMITS.name}
        placeholder="For example, Foundation degree or HND"
        error={errors.name}
      />
      <TextField
        label="Short name in summaries"
        value={shortName}
        onChange={(event) => setShortName(event.target.value)}
        maxLength={CATALOGUE_LIMITS.shortName}
        placeholder="For example, Foundation degree"
        error={errors.shortName}
      />
      <TextField
        label="Hint (optional)"
        value={hint}
        onChange={(event) => setHint(event.target.value)}
        maxLength={CATALOGUE_LIMITS.hint}
        placeholder="For example, HND, associate degree"
        helper="Shown under the level in onboarding."
        error={errors.hint}
      />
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
