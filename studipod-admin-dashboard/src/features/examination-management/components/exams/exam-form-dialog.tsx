'use client';

import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';

import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';

import {
  CATALOGUE_LIMITS,
  type CatalogueCountry,
  type CatalogueExam,
  type ExamDetailsInput,
} from '../../api/contract';
import { useCreateExam, useProfessionGroups, useUpdateExam } from '../../api/queries';
import { fieldErrorsFrom, notifyCatalogueFailure, type FieldErrors } from '../../lib/errors';
import { countryInSentence, isPhoneScreen, plural } from '../../lib/format';
import { SelectField, SwitchField, TextAreaField } from '../shared/controls';
import { DialogFrame, EffectList, FormFooter } from '../shared/dialogs';
import { ByScreen } from '../shared/states';
import { MonthPicker } from './month-picker';

type ExamFormDialogProps = {
  open: boolean;
  onClose: () => void;
  /** The exam to edit; omit to add one. */
  exam?: CatalogueExam;
  countries: ReadonlyArray<CatalogueCountry>;
};

/** Add an exam, or edit its name, country and what the Exam directory shows about it. */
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

const tidy = (text: string) => text.trim().replace(/\s+/g, ' ');

/** One subject per line, tidied, without blank lines or repeats (first spelling kept). */
export function coversFrom(text: string): string[] {
  const seen = new Set<string>();
  return text
    .split('\n')
    .map(tidy)
    .filter((line) => {
      const key = line.toLocaleLowerCase('en-GB');
      if (!line || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

const sameList = <T,>(a: ReadonlyArray<T>, b: ReadonlyArray<T>) =>
  a.length === b.length && a.every((item, index) => item === b[index]);

type Details = {
  /** '' for no category. */
  groupId: string;
  organisation: string;
  summary: string;
  about: string;
  covers: ReadonlyArray<string>;
  usualMonths: ReadonlyArray<number>;
};

const EMPTY: Details = {
  groupId: '',
  organisation: '',
  summary: '',
  about: '',
  covers: [],
  usualMonths: [],
};

/** Only what changed (editing) or what was filled in (adding). */
function detailChanges(next: Details, before: Details): ExamDetailsInput {
  return {
    ...(next.groupId !== before.groupId ? { groupId: next.groupId || null } : {}),
    ...(next.organisation !== before.organisation ? { organisation: next.organisation } : {}),
    ...(next.summary !== before.summary ? { summary: next.summary } : {}),
    ...(next.about !== before.about ? { about: next.about } : {}),
    ...(!sameList(next.covers, before.covers) ? { covers: [...next.covers] } : {}),
    ...(!sameList(next.usualMonths, before.usualMonths)
      ? { usualMonths: [...next.usualMonths] }
      : {}),
  };
}

function checkCovers(covers: ReadonlyArray<string>): string | undefined {
  if (covers.length > CATALOGUE_LIMITS.maxCovers)
    return `List up to ${CATALOGUE_LIMITS.maxCovers} subjects.`;
  if (covers.some((line) => line.length > CATALOGUE_LIMITS.cover))
    return `Keep each subject to ${CATALOGUE_LIMITS.cover} characters.`;
  return undefined;
}

function savedDetails(exam: CatalogueExam | undefined): Details {
  return exam
    ? {
        groupId: exam.groupId ?? '',
        organisation: exam.organisation,
        summary: exam.summary,
        about: exam.about,
        covers: exam.covers,
        usualMonths: exam.usualMonths,
      }
    : EMPTY;
}

function ExamForm({ open, onClose, exam, countries }: ExamFormDialogProps) {
  const create = useCreateExam();
  const update = useUpdateExam();
  const groups = useProfessionGroups();
  const saved = savedDetails(exam);
  const [name, setName] = useState(exam?.name ?? '');
  const [countryCode, setCountryCode] = useState(exam?.countryCode ?? '');
  const [groupId, setGroupId] = useState(saved.groupId);
  const [organisation, setOrganisation] = useState(saved.organisation);
  const [summary, setSummary] = useState(saved.summary);
  const [about, setAbout] = useState(saved.about);
  const [coversText, setCoversText] = useState(saved.covers.join('\n'));
  const [usualMonths, setUsualMonths] = useState<number[]>([...saved.usualMonths]);
  const [live, setLive] = useState(true);
  const [errors, setErrors] = useState<FieldErrors>({});
  const isPending = create.isPending || update.isPending;
  const countryName = (code: string) => countries.find((c) => c.code === code)?.name ?? code;
  const clearError = (field: string) => {
    if (errors[field]) setErrors(({ [field]: _removed, ...rest }) => rest);
  };

  const close = () => {
    setErrors({});
    if (!exam) {
      setName('');
      setCountryCode('');
      setGroupId('');
      setOrganisation('');
      setSummary('');
      setAbout('');
      setCoversText('');
      setUsualMonths([]);
      setLive(true);
    }
    onClose();
  };

  const submit = async () => {
    const trimmed = tidy(name);
    const details: Details = {
      groupId,
      organisation: tidy(organisation),
      summary: tidy(summary),
      about: about.trim(),
      covers: coversFrom(coversText),
      usualMonths: [...usualMonths].sort((a, b) => a - b),
    };
    const problems: Record<string, string> = {};
    if (!trimmed) problems.name = 'Enter the exam name.';
    if (!countryCode) problems.countryCode = 'Choose the country this exam belongs to.';
    const coversProblem = checkCovers(details.covers);
    if (coversProblem) problems.covers = coversProblem;
    setErrors(problems);
    if (Object.keys(problems).length > 0) return;

    try {
      if (exam) {
        const changes = {
          ...(trimmed !== exam.name ? { name: trimmed } : {}),
          ...(countryCode !== exam.countryCode ? { countryCode } : {}),
          ...detailChanges(details, saved),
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
        await create.mutateAsync({
          name: trimmed,
          countryCode,
          live,
          ...detailChanges(details, EMPTY),
        });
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

  const countryOptions = [...countries]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((country) => ({ value: country.code, label: country.name }));
  const categoryOptions = [
    { value: '', label: 'No category' },
    ...(groups.data ?? []).map((group) => ({ value: group.id, label: group.name })),
  ];

  return (
    <DialogFrame
      open={open}
      onClose={close}
      size="lg"
      icon={exam ? Pencil : Plus}
      title={exam ? `Edit ${exam.name}` : 'Add an exam'}
      description={
        exam ? (
          <ByScreen phone="Fix the name, country or directory details.">
            Fix the name or country, or what candidates read about it in the Exam directory.
          </ByScreen>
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
          clearError('name');
        }}
        maxLength={CATALOGUE_LIMITS.name}
        placeholder="e.g. MRCEM Primary"
        error={errors.name}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Country"
          value={countryCode}
          onChange={(code) => {
            setCountryCode(code);
            clearError('countryCode');
          }}
          options={countryOptions}
          placeholder="Choose a country"
          error={errors.countryCode}
        />
        <SelectField
          label="Category"
          value={groupId}
          onChange={(id) => {
            setGroupId(id);
            clearError('groupId');
          }}
          options={categoryOptions}
          helper="The Exam directory’s Category filter."
          error={errors.groupId}
        />
      </div>
      <TextField
        label="Exam body (optional)"
        value={organisation}
        onChange={(event) => setOrganisation(event.target.value)}
        maxLength={CATALOGUE_LIMITS.organisation}
        placeholder="e.g. Royal College of Emergency Medicine"
        error={errors.organisation}
      />
      <TextField
        label="Summary (optional)"
        value={summary}
        onChange={(event) => setSummary(event.target.value)}
        maxLength={CATALOGUE_LIMITS.summary}
        placeholder="One line for the directory card"
        error={errors.summary}
      />
      <TextAreaField
        label="About this exam (optional)"
        value={about}
        onChange={(event) => setAbout(event.target.value)}
        maxLength={CATALOGUE_LIMITS.about}
        helper={`${about.trim().length} of ${CATALOGUE_LIMITS.about} characters.`}
      />
      <TextAreaField
        label="What it covers (optional)"
        value={coversText}
        onChange={(event) => {
          setCoversText(event.target.value);
          clearError('covers');
        }}
        placeholder={'Anatomy\nPhysiology'}
        error={errors.covers}
        helper={`One subject per line, up to ${CATALOGUE_LIMITS.maxCovers}, in the order candidates see them.`}
      />
      <MonthPicker value={usualMonths} onChange={setUsualMonths} />
      {exam ? (
        exam.candidates > 0 ? (
          <EffectList
            title="Who this affects"
            tone="warning"
            items={[
              `${plural(exam.candidates, 'candidate')} ${exam.candidates === 1 ? 'has' : 'have'} chosen this exam`,
              'They see the changes straight away; their matches don’t change',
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
