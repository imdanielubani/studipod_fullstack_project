'use client';

import { Pencil, Plus, Trash } from 'lucide-react';
import { useState } from 'react';

import { Button, TextButton } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import { isApiError } from '@/services/http/api-error';

import {
  CATALOGUE_ERROR_CODES,
  CATALOGUE_LIMITS,
  type CatalogueCountry,
  type CatalogueRegion,
} from '../../api/contract';
import { useCreateRegion, useUpdateRegion } from '../../api/queries';
import { fieldErrorsFrom, notifyCatalogueFailure, type FieldErrors } from '../../lib/errors';
import { countryInSentence, plural } from '../../lib/format';
import { SelectField } from '../shared/controls';
import { DialogFrame, EffectList, FormFooter } from '../shared/dialogs';
import { ByScreen } from '../shared/states';

const clean = (value: string) => value.trim().replace(/\s+/g, ' ');

type Zone = { id: string; name: string };

type RegionDialogProps = {
  onClose: () => void;
  countries: ReadonlyArray<CatalogueCountry>;
  countryCode: string;
  region?: CatalogueRegion;
};

/** Add a region to a country, or rename it and change its time zones (1 to 4). */
export function RegionFormDialog({
  onClose,
  countries,
  countryCode: initialCountry,
  region,
}: RegionDialogProps) {
  const create = useCreateRegion();
  const update = useUpdateRegion();
  const [countryCode, setCountryCode] = useState(region?.countryCode ?? initialCountry);
  const [name, setName] = useState(region?.name ?? '');
  const country = countries.find((c) => c.code === countryCode);
  const [zones, setZones] = useState<Zone[]>(
    region?.timezones.map((zone) => ({ id: zone.id, name: zone.name })) ?? [
      { id: country?.timezones[0] ?? '', name: '' },
    ],
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  // "Europe/London · UK time" where the name candidates see is known.
  const zoneNames = new Map(
    (region?.timezones ?? []).filter((zone) => zone.name).map((zone) => [zone.id, zone.name]),
  );
  const zoneOptions = [...new Set([...(country?.timezones ?? []), ...zones.map((zone) => zone.id)])]
    .filter(Boolean)
    .map((id) => ({ value: id, label: zoneNames.has(id) ? `${id} · ${zoneNames.get(id)}` : id }));
  const inCountry = countryInSentence(country?.name ?? countryCode);

  const setZone = (index: number, change: Partial<Zone>) =>
    setZones((current) => current.map((zone, i) => (i === index ? { ...zone, ...change } : zone)));

  const submit = async () => {
    const trimmed = clean(name);
    const problems: Record<string, string> = {};
    if (!countryCode) problems.countryCode = 'Choose a country.';
    if (!trimmed) problems.name = 'Enter the region name.';
    if (zones.some((zone) => !zone.id)) problems.timezones = 'Choose a time zone.';
    setErrors(problems);
    if (Object.keys(problems).length > 0) return;
    const timezones = zones.map((zone) => ({
      id: zone.id,
      ...(clean(zone.name) ? { name: clean(zone.name) } : {}),
    }));
    try {
      if (region) {
        await update.mutateAsync({ id: region.id, countryCode, name: trimmed, timezones });
        notify.success({
          id: 'region-saved',
          title: 'Changes saved',
          description:
            region.candidates > 0
              ? `${trimmed} is updated for ${plural(region.candidates, 'candidate')}.`
              : `${trimmed} is updated.`,
        });
      } else {
        await create.mutateAsync({ countryCode, name: trimmed, timezones });
        notify.success({
          id: 'region-added',
          title: 'Region added',
          description: `Candidates in ${inCountry} can pick ${trimmed}.`,
        });
      }
      onClose();
    } catch (error: unknown) {
      if (isApiError(error) && error.code === CATALOGUE_ERROR_CODES.duplicate) {
        setErrors({ name: `${trimmed} is already a region in ${inCountry}.` });
        return;
      }
      const fieldErrors = fieldErrorsFrom(error);
      if (fieldErrors) setErrors(fieldErrors);
      else notifyCatalogueFailure(error);
    }
  };

  return (
    <DialogFrame
      open
      onClose={onClose}
      icon={region ? Pencil : Plus}
      title={region ? `Edit ${region.name}` : 'Add a region'}
      description={
        region ? (
          'Fix the name or the time zone.'
        ) : (
          <ByScreen phone="It sets the time zone for candidates who pick it.">
            Candidates pick a region after their country, and it sets their time zone.
          </ByScreen>
        )
      }
      onSubmit={() => void submit()}
      footer={
        <FormFooter
          onCancel={onClose}
          submitLabel={region ? 'Save changes' : 'Add region'}
          pendingLabel={region ? 'Saving…' : 'Adding…'}
          isPending={create.isPending || update.isPending}
        />
      }
    >
      {region ? null : (
        <SelectField
          label="Country"
          value={countryCode}
          onChange={(code) => {
            setCountryCode(code);
            setZones([
              { id: countries.find((c) => c.code === code)?.timezones[0] ?? '', name: '' },
            ]);
          }}
          placeholder="Choose a country"
          options={[...countries]
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((c) => ({ value: c.code, label: c.name }))}
          error={errors.countryCode}
        />
      )}
      <TextField
        label="Region name"
        value={name}
        onChange={(event) => {
          setName(event.target.value);
          if (errors.name) setErrors(({ name: _name, ...rest }) => rest);
        }}
        maxLength={CATALOGUE_LIMITS.name}
        error={errors.name}
      />
      {zones.map((zone, index) => (
        <div key={index} className="flex flex-col gap-2">
          <div className="flex items-start gap-2">
            <SelectField
              label={zones.length > 1 ? `Time zone ${index + 1}` : 'Time zone'}
              value={zone.id}
              onChange={(id) => setZone(index, { id })}
              placeholder="Choose a time zone"
              options={zoneOptions}
              error={index === 0 ? errors.timezones : undefined}
              helper={
                zones.length === 1 && !region ? (
                  <span className="max-md:hidden">
                    Add a second time zone only if the region spans two.
                  </span>
                ) : undefined
              }
            />
            {zones.length > 1 ? (
              <Button
                variant="secondary"
                aria-label={`Remove time zone ${index + 1}`}
                onClick={() => setZones((current) => current.filter((_, i) => i !== index))}
                className="mt-7 w-10 shrink-0 px-0"
              >
                <Trash aria-hidden className="size-4" />
              </Button>
            ) : null}
          </div>
          {zones.length > 1 ? (
            <TextField
              label={`Name candidates see for time zone ${index + 1}`}
              value={zone.name}
              onChange={(event) => setZone(index, { name: event.target.value })}
              maxLength={60}
              placeholder="e.g. Eastern time"
            />
          ) : null}
        </div>
      ))}
      {/* A second zone is rare: offered when adding, or when the region already has several. */}
      {zones.length < CATALOGUE_LIMITS.maxTimezones && (!region || zones.length > 1) ? (
        <TextButton
          className="self-start"
          onClick={() => setZones((current) => [...current, { id: '', name: '' }])}
        >
          Add another time zone
        </TextButton>
      ) : null}
      {region && region.candidates > 0 ? (
        <EffectList
          title="Who this affects"
          tone="warning"
          items={[
            `${plural(region.candidates, 'candidate')} ${region.candidates === 1 ? 'lives' : 'live'} in ${region.name}`,
            'A new time zone moves their session times and reminders',
          ]}
        />
      ) : null}
    </DialogFrame>
  );
}

/** One-field dialog: add or rename a profession group, or rename a language. */
export function NameDialog({
  onClose,
  title,
  description,
  label,
  initialName = '',
  submitLabel,
  onSave,
  isPending,
  isRename,
}: {
  onClose: () => void;
  title: string;
  description: string;
  label: string;
  initialName?: string;
  submitLabel: string;
  onSave: (name: string) => Promise<unknown>;
  isPending: boolean;
  isRename: boolean;
}) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | undefined>();
  const submit = async () => {
    const trimmed = clean(name);
    if (!trimmed) {
      setError(`Enter the ${label.toLowerCase()}.`);
      return;
    }
    try {
      await onSave(trimmed);
      onClose();
    } catch (failure: unknown) {
      const fieldErrors = fieldErrorsFrom(failure);
      if (fieldErrors) setError(Object.values(fieldErrors)[0]);
      else notifyCatalogueFailure(failure);
    }
  };
  return (
    <DialogFrame
      open
      onClose={onClose}
      icon={isRename ? Pencil : Plus}
      title={title}
      description={description}
      onSubmit={() => void submit()}
      footer={
        <FormFooter
          onCancel={onClose}
          submitLabel={submitLabel}
          pendingLabel="Saving…"
          isPending={isPending}
        />
      }
    >
      <TextField
        label={label}
        value={name}
        onChange={(event) => {
          setName(event.target.value);
          setError(undefined);
        }}
        maxLength={CATALOGUE_LIMITS.name}
        error={error}
      />
    </DialogFrame>
  );
}

/** Add a language with its ISO code. */
export function AddLanguageDialog({
  onClose,
  onSave,
  isPending,
}: {
  onClose: () => void;
  onSave: (input: { code: string; name: string }) => Promise<unknown>;
  isPending: boolean;
}) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const submit = async () => {
    const input = { code: code.trim().toLowerCase(), name: clean(name) };
    const problems: Record<string, string> = {};
    if (!/^[a-z]{2,3}$/.test(input.code))
      problems.code = 'Use the 2-letter ISO code (or a 3-letter one), for example “tl”.';
    if (!input.name) problems.name = 'Enter the language name.';
    setErrors(problems);
    if (Object.keys(problems).length > 0) return;
    try {
      await onSave(input);
      onClose();
    } catch (failure: unknown) {
      const fieldErrors = fieldErrorsFrom(failure);
      if (fieldErrors) setErrors(fieldErrors);
      else notifyCatalogueFailure(failure);
    }
  };
  return (
    <DialogFrame
      open
      onClose={onClose}
      icon={Plus}
      title="Add a language"
      description="Candidates pick their main language and any others in step 6."
      onSubmit={() => void submit()}
      footer={
        <FormFooter
          onCancel={onClose}
          submitLabel="Add language"
          pendingLabel="Adding…"
          isPending={isPending}
        />
      }
    >
      {/* Name and code side by side from 640px, as designed. */}
      <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
        <TextField
          label="Language name"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            if (errors.name) setErrors(({ name: _name, ...rest }) => rest);
          }}
          maxLength={CATALOGUE_LIMITS.name}
          error={errors.name}
        />
        <TextField
          label="Code (ISO 639-1)"
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
            if (errors.code) setErrors(({ code: _code, ...rest }) => rest);
          }}
          maxLength={3}
          error={errors.code}
        />
      </div>
    </DialogFrame>
  );
}
