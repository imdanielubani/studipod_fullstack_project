'use client';

import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';

import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';

import { CATALOGUE_LIMITS, type CatalogueCountry, type CatalogueExam } from '../../api/contract';
import { useCreateExam, useUpdateExam } from '../../api/queries';
import { fieldErrorsFrom, notifyCatalogueFailure, type FieldErrors } from '../../lib/errors';
import { countryInSentence, isPhoneScreen, plural } from '../../lib/format';
import { SelectField, SwitchField } from '../shared/controls';
import { DialogFrame, EffectList, FormFooter } from '../shared/dialogs';
import { ByScreen } from '../shared/states';

type ExamFormDialogProps = {
  open: boolean;
  onClose: () => void;
  /** The exam to edit; omit to add one. */
  exam?: CatalogueExam;
  countries: ReadonlyArray<CatalogueCountry>;
};

/** Add an exam, or edit its name and country. */
export function ExamFormDialog({ open, onClose, exam, countries }: ExamFormDialogProps) {
  return (
    <ExamForm
      open={open}
      onClose={onClose}
      exam={exam}
      countries={countries}
      key={exam?.id ?? 'new'}
    />
  );
}

function ExamForm({ open, onClose, exam, countries }: ExamFormDialogProps) {
  const create = useCreateExam();
  const update = useUpdateExam();
  const [name, setName] = useState(exam?.name ?? '');
  const [countryCode, setCountryCode] = useState(exam?.countryCode ?? '');
  const [live, setLive] = useState(true);
  const [errors, setErrors] = useState<FieldErrors>({});
  const isPending = create.isPending || update.isPending;
  const countryName = (code: string) => countries.find((c) => c.code === code)?.name ?? code;

  const close = () => {
    setErrors({});
    if (!exam) {
      setName('');
      setCountryCode('');
      setLive(true);
    }
    onClose();
  };

  const submit = async () => {
    const trimmed = name.trim().replace(/\s+/g, ' ');
    const problems: Record<string, string> = {};
    if (!trimmed) problems.name = 'Enter the exam name.';
    if (!countryCode) problems.countryCode = 'Choose the country this exam belongs to.';
    setErrors(problems);
    if (Object.keys(problems).length > 0) return;

    try {
      if (exam) {
        const changes = {
          ...(trimmed !== exam.name ? { name: trimmed } : {}),
          ...(countryCode !== exam.countryCode ? { countryCode } : {}),
        };
        if (Object.keys(changes).length > 0) await update.mutateAsync({ id: exam.id, ...changes });
        notify.success({
          id: 'exam-saved',
          title: 'Changes saved',
          description:
            exam.candidates > 0
              ? `${trimmed} is updated for ${plural(exam.candidates, 'candidate')}.`
              : `${trimmed} is updated.`,
        });
      } else {
        await create.mutateAsync({ name: trimmed, countryCode, live });
        const country = countryInSentence(countryName(countryCode));
        notify.success({
          id: 'exam-added',
          title: 'Exam added',
          description: !live
            ? `${trimmed} is in the catalogue, hidden from candidates for now.`
            : isPhoneScreen()
              ? `${trimmed} is live in ${country}.`
              : `${trimmed} is live for candidates in ${country}.`,
        });
      }
      close();
    } catch (error: unknown) {
      const fieldErrors = fieldErrorsFrom(error);
      if (fieldErrors) setErrors(fieldErrors);
      else notifyCatalogueFailure(error);
    }
  };

  const options = [...countries]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((country) => ({ value: country.code, label: country.name }));

  return (
    <DialogFrame
      open={open}
      onClose={close}
      icon={exam ? Pencil : Plus}
      title={exam ? `Edit ${exam.name}` : 'Add an exam'}
      description={
        exam ? (
          'Fix the name or move it to another country.'
        ) : (
          <ByScreen phone="Use the name candidates know it by.">
            Use the name candidates know it by. Each exam belongs to one country.
          </ByScreen>
        )
      }
      onSubmit={() => void submit()}
      footer={
        <FormFooter
          onCancel={close}
          submitLabel={exam ? 'Save changes' : 'Add exam'}
          pendingLabel={exam ? 'Saving…' : 'Adding…'}
          isPending={isPending}
        />
      }
    >
      <TextField
        label="Exam name"
        value={name}
        onChange={(event) => {
          setName(event.target.value);
          if (errors.name) setErrors(({ name: _name, ...rest }) => rest);
        }}
        maxLength={CATALOGUE_LIMITS.name}
        placeholder="e.g. MRCEM Primary"
        error={errors.name}
      />
      <SelectField
        label="Country"
        value={countryCode}
        onChange={(code) => {
          setCountryCode(code);
          if (errors.countryCode) setErrors(({ countryCode: _code, ...rest }) => rest);
        }}
        options={options}
        placeholder="Choose a country"
        error={errors.countryCode}
      />
      {exam ? (
        exam.candidates > 0 ? (
          <EffectList
            title="Who this affects"
            tone="warning"
            items={[
              `${plural(exam.candidates, 'candidate')} ${exam.candidates === 1 ? 'has' : 'have'} chosen this exam`,
              'They see the new name straight away; their matches don’t change',
            ]}
          />
        ) : null
      ) : (
        <SwitchField
          checked={live}
          onChange={setLive}
          label="Show to candidates now"
          description={
            <ByScreen phone="They can choose it in onboarding and the Exam directory.">
              Candidates in this country can choose it in onboarding and the Exam directory.
            </ByScreen>
          }
        />
      )}
    </DialogFrame>
  );
}
