'use client';

import { ArrowDown, ArrowUp, Info, Plus, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import {
  SwitchField,
  TextAreaField,
} from '@/features/examination-management/components/shared/controls';

import { BILLING_LIMITS as LIMITS } from '../../api/contract';
import { moveItem, newFeature, type PlanForm, type PlanFormErrors } from '../../lib/plan-form';
import { SettingsCard } from '../billing-ui';

export type SectionProps = {
  form: PlanForm;
  errors: PlanFormErrors;
  update: (change: Partial<PlanForm>) => void;
  isReadOnly: boolean;
  isDefault: boolean;
  index: number;
};

function Note({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-lg bg-canvas px-3.5 py-2.5 text-caption text-fg-secondary">
      <Info aria-hidden className="mt-px size-3.5 shrink-0 text-icon-brand" />
      <span>{children}</span>
    </p>
  );
}

export function DetailsSection({
  form,
  errors,
  update,
  isReadOnly,
  isDefault,
  index,
  isNew,
}: SectionProps & { isNew: boolean }) {
  return (
    <SettingsCard index={index} title="Details" subtitle="How the plan reads on Compare plans.">
      {isNew ? (
        <TextField
          label="Key"
          value={form.key}
          onChange={(event) => update({ key: event.target.value.toLowerCase() })}
          placeholder="plus"
          maxLength={40}
          helper="Used by the app and in links. It can’t change later."
          error={errors.key}
          disabled={isReadOnly}
          autoComplete="off"
        />
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Name"
          value={form.name}
          onChange={(event) => update({ name: event.target.value })}
          maxLength={LIMITS.nameMax}
          error={errors.name}
          disabled={isReadOnly}
        />
        <TextField
          label="Badge (optional)"
          value={form.badge}
          onChange={(event) => update({ badge: event.target.value })}
          placeholder="Most popular"
          maxLength={LIMITS.badgeMax}
          error={errors.badge}
          disabled={isReadOnly}
        />
      </div>
      <TextAreaField
        label="Description"
        value={form.description}
        onChange={(event) => update({ description: event.target.value })}
        maxLength={LIMITS.descriptionMax}
        rows={2}
        helper={`${form.description.length} of ${LIMITS.descriptionMax} characters.`}
        error={errors.description}
        disabled={isReadOnly}
      />
      {isDefault ? null : (
        <TextField
          label="Coming soon label (optional)"
          value={form.comingSoonLabel}
          onChange={(event) => update({ comingSoonLabel: event.target.value })}
          placeholder="Coming in 2027"
          maxLength={LIMITS.comingSoonMax}
          helper="Shown instead of a price. Candidates can’t buy it, but they can join the waitlist."
          error={errors.comingSoonLabel}
          disabled={isReadOnly}
        />
      )}
      <SwitchField
        label="Visible to candidates"
        description="Hidden plans don’t show on Compare plans or the Pricing page. People already on them keep them."
        checked={form.isVisible}
        onChange={(isVisible) => update({ isVisible })}
        disabled={isReadOnly}
      />
    </SettingsCard>
  );
}

export function PricesSection({
  form,
  errors,
  update,
  isReadOnly,
  isDefault,
  index,
}: SectionProps) {
  if (isDefault) {
    return (
      <SettingsCard index={index} title="Price" subtitle="The Free plan has no price.">
        <Note>Everyone starts on Free, and it can’t be bought, so it has no prices.</Note>
      </SettingsCard>
    );
  }
  return (
    <SettingsCard
      index={index}
      title="Prices"
      subtitle="In US dollars. Everyone pays in US dollars, whatever their country."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Monthly price (USD)"
          value={form.monthlyPrice}
          onChange={(event) => update({ monthlyPrice: event.target.value })}
          inputMode="decimal"
          placeholder="9.99"
          helper="Leave empty for no monthly price."
          error={errors.monthlyPrice}
          disabled={isReadOnly}
        />
        <TextField
          label="Yearly price (USD)"
          value={form.yearlyPrice}
          onChange={(event) => update({ yearlyPrice: event.target.value })}
          inputMode="decimal"
          placeholder="99"
          helper="Leave empty for no yearly price."
          error={errors.yearlyPrice}
          disabled={isReadOnly}
        />
      </div>
      <Note>
        Changing a price creates a new price in Stripe. People already paying keep their current
        price; new checkouts use the new one.
      </Note>
    </SettingsCard>
  );
}

export function FeaturesSection({ form, errors, update, isReadOnly, index }: SectionProps) {
  const { features } = form;
  const setText = (id: string, text: string) =>
    update({ features: features.map((f) => (f.id === id ? { ...f, text } : f)) });
  const isFull = features.length >= LIMITS.featuresMax;

  return (
    <SettingsCard
      index={index}
      title="Features"
      subtitle={`The ticked list on the plan card, in this order. Up to ${LIMITS.featuresMax}.`}
      action={
        isReadOnly ? null : (
          <Button
            variant="secondary"
            onClick={() => update({ features: [...features, newFeature()] })}
            disabled={isFull}
          >
            <Plus aria-hidden className="size-4" />
            Add feature
          </Button>
        )
      }
    >
      {features.length === 0 ? (
        <p className="text-body-sm text-fg-secondary">No features listed yet.</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {features.map((feature, position) => (
            <li key={feature.id} className="flex items-start gap-2">
              <TextField
                label={`Feature ${position + 1}`}
                value={feature.text}
                onChange={(event) => setText(feature.id, event.target.value)}
                maxLength={LIMITS.featureMax}
                error={errors[`feature-${feature.id}`]}
                disabled={isReadOnly}
                className="min-w-0 flex-1"
              />
              {isReadOnly ? null : (
                <div className="mt-7 flex shrink-0 gap-1">
                  <IconButton
                    label={`Move feature ${position + 1} up`}
                    disabled={position === 0}
                    onClick={() => update({ features: moveItem(features, position, -1) })}
                  >
                    <ArrowUp aria-hidden className="size-4" />
                  </IconButton>
                  <IconButton
                    label={`Move feature ${position + 1} down`}
                    disabled={position === features.length - 1}
                    onClick={() => update({ features: moveItem(features, position, 1) })}
                  >
                    <ArrowDown aria-hidden className="size-4" />
                  </IconButton>
                  <IconButton
                    label={`Remove feature ${position + 1}`}
                    onClick={() =>
                      update({ features: features.filter((f) => f.id !== feature.id) })
                    }
                  >
                    <Trash2 aria-hidden className="size-4 text-icon-danger" />
                  </IconButton>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      {errors.features ? <p className="text-caption text-danger-fg">{errors.features}</p> : null}
    </SettingsCard>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-10 place-items-center rounded-md border border-line text-icon-strong transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none disabled:pointer-events-none disabled:text-fg-disabled"
    >
      {children}
    </button>
  );
}

export function LimitsSection({
  form,
  errors,
  update,
  isReadOnly,
  isDefault,
  index,
}: SectionProps) {
  return (
    <SettingsCard
      index={index}
      title="Limits"
      subtitle="What someone on this plan can do. The app enforces these straight away."
    >
      <div className="flex flex-col gap-3 rounded-lg border border-line p-4">
        <SwitchField
          label="Unlimited partner requests"
          checked={form.partnerRequestsUnlimited}
          onChange={(partnerRequestsUnlimited) => update({ partnerRequestsUnlimited })}
          disabled={isReadOnly}
        />
        {form.partnerRequestsUnlimited ? null : (
          <TextField
            label="Partner requests a week"
            value={form.partnerRequestsPerWeek}
            onChange={(event) => update({ partnerRequestsPerWeek: event.target.value })}
            inputMode="numeric"
            error={errors.partnerRequestsPerWeek}
            helper={
              isDefault
                ? 'This is also the Matching weekly request limit (Matching › Configuration). Change it in either place.'
                : 'Accepting requests and messaging partners don’t count.'
            }
            disabled={isReadOnly}
          />
        )}
      </div>
      <TextField
        label="Study groups they can create"
        value={form.studyGroupsMax}
        onChange={(event) => update({ studyGroupsMax: event.target.value })}
        inputMode="numeric"
        helper="0 means they can join groups but can’t create one."
        error={errors.studyGroupsMax}
        disabled={isReadOnly}
      />
      <div className="flex flex-col gap-3 rounded-lg border border-line p-4">
        <SwitchField
          label="Unlimited video minutes"
          description="Fair use still applies when it’s set below."
          checked={form.videoUnlimited}
          onChange={(videoUnlimited) => update({ videoUnlimited })}
          disabled={isReadOnly}
        />
        {form.videoUnlimited ? null : (
          <TextField
            label="Video minutes a month"
            value={form.videoMinutesPerMonth}
            onChange={(event) => update({ videoMinutesPerMonth: event.target.value })}
            inputMode="numeric"
            error={errors.videoMinutesPerMonth}
            disabled={isReadOnly}
          />
        )}
        <TextField
          label="Fair use hours a month (optional)"
          value={form.videoFairUseHours}
          onChange={(event) => update({ videoFairUseHours: event.target.value })}
          inputMode="numeric"
          helper="Leave empty for no fair use limit."
          error={errors.videoFairUseHours}
          disabled={isReadOnly}
        />
      </div>
      <div className="flex flex-col gap-3 rounded-lg border border-line p-4">
        <SwitchField
          label="Group mock exams"
          checked={form.groupMockIncluded}
          onChange={(groupMockIncluded) => update({ groupMockIncluded })}
          disabled={isReadOnly}
        />
        {form.groupMockIncluded ? (
          <TextField
            label="Largest group mock (people)"
            value={form.groupMockSize}
            onChange={(event) => update({ groupMockSize: event.target.value })}
            inputMode="numeric"
            error={errors.groupMockSize}
            disabled={isReadOnly}
          />
        ) : null}
      </div>
      <SwitchField
        label="Priority support"
        checked={form.prioritySupport}
        onChange={(prioritySupport) => update({ prioritySupport })}
        disabled={isReadOnly}
      />
      <SwitchField
        label="Examiner-marked practice"
        checked={form.examinerPractice}
        onChange={(examinerPractice) => update({ examinerPractice })}
        disabled={isReadOnly}
      />
    </SettingsCard>
  );
}
