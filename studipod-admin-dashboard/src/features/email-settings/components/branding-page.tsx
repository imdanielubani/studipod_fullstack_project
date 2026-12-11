'use client';

import { ImageUp, Plus, Trash2 } from 'lucide-react';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import {
  SegmentedTabs,
  SelectField,
  SwitchField,
  TextAreaField,
} from '@/features/examination-management/components/shared/controls';
import { cn } from '@/lib/utils';
import { isApiError } from '@/services/http/api-error';

import {
  COLOR_KEYS,
  EMAIL_LIMITS,
  EMAIL_SETTINGS_ERROR_CODES as CODES,
  SOCIAL_LABELS,
  SOCIAL_PLATFORMS,
  brandingInputOf,
  brandingInputSchema,
  type Audience,
  type Branding,
  type BrandingInput,
  type ColorKey,
  type ImageKind,
  type SocialPlatform,
} from '../api/contract';
import {
  useEmailBranding,
  useEmailPreview,
  useEmailTemplates,
  useRemoveBrandingImage,
  useSaveBranding,
  useUploadBrandingImage,
} from '../api/queries';
import { normaliseHex } from '../lib/colors';
import {
  AUDIENCE_LABELS,
  BRANDING_PREVIEW_TEMPLATE,
  editedLine,
  imageErrorMessage,
} from '../lib/format';
import { useDebouncedValue, useUnsavedChangesWarning } from '../lib/hooks';
import { useEmailPermissions } from '../lib/permissions';
import { EmailPreview, LeaveDialog, LoadErrorState, NoEmailAccess, SettingsCard } from './email-ui';
import { EMAIL_TEMPLATES_CRUMB, SETTINGS_CRUMB } from './templates-page';

const PREVIEW_DELAY_MS = 400;

export const COLOR_FIELDS: Record<ColorKey, { label: string; help: string }> = {
  page: { label: 'Page', help: 'Behind the email card.' },
  header: { label: 'Header', help: 'The bar with the logo.' },
  banner: { label: 'Banner', help: 'Behind the label and heading.' },
  accent: { label: 'Buttons and links', help: 'Buttons, links, the code box and the label.' },
  footer: { label: 'Footer', help: 'The bottom bar with the social links.' },
};

/** Errors by path ("contact.buttonUrl", "socials.1.url"), first message wins. */
export function brandingErrors(input: BrandingInput): Record<string, string> {
  const parsed = brandingInputSchema.safeParse(input);
  if (parsed.success) return {};
  const errors: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const path = issue.path.join('.');
    errors[path] ??= issue.message;
  }
  return errors;
}

const sameInput = (a: BrandingInput, b: BrandingInput) => JSON.stringify(a) === JSON.stringify(b);

/** Settings › Email templates › Branding for one audience. */
export function BrandingPage({ audience }: { audience: Audience }) {
  const { canView } = useEmailPermissions();
  const branding = useEmailBranding(audience);
  const title = audience === 'candidate' ? 'Candidate email branding' : 'Staff email branding';

  const header = (
    <PageHeader
      title={title}
      description={`Logo, banner, colours and contact details in every email to ${AUDIENCE_LABELS[audience].who}.`}
      breadcrumb={[SETTINGS_CRUMB, EMAIL_TEMPLATES_CRUMB, { label: 'Branding' }]}
      back={{
        href: `${EMAIL_TEMPLATES_CRUMB.href}${audience === 'staff' ? '?audience=staff' : ''}`,
        label: 'Email templates',
      }}
    />
  );

  if (!canView) {
    return (
      <>
        {header}
        <PageContent>
          <NoEmailAccess />
        </PageContent>
      </>
    );
  }
  return (
    <>
      {header}
      <PageContent>
        {branding.isPending ? (
          <BrandingSkeleton />
        ) : branding.isError ? (
          <LoadErrorState
            title="We couldn’t load the branding"
            error={branding.error}
            onRetry={() => void branding.refetch()}
            isRetrying={branding.isFetching}
          />
        ) : (
          <BrandingEditor key={audience} branding={branding.data} />
        )}
      </PageContent>
    </>
  );
}

type View = 'edit' | 'preview';

function BrandingEditor({ branding }: { branding: Branding }) {
  const router = useRouter();
  const { canManage } = useEmailPermissions();
  const audience = branding.audience;
  const saved = brandingInputOf(branding);
  const [draft, setDraft] = useState<BrandingInput>(saved);
  const [showErrors, setShowErrors] = useState(false);
  const [view, setView] = useState<View>('edit');
  const [previewKey, setPreviewKey] = useState(BRANDING_PREVIEW_TEMPLATE[audience]);
  const [leaving, setLeaving] = useState(false);
  const save = useSaveBranding();
  const templates = useEmailTemplates();

  const hasChanges = !sameInput(draft, saved);
  useUnsavedChangesWarning(hasChanges);
  const errors = brandingErrors(draft);
  const isValid = Object.keys(errors).length === 0;
  // Colours and links show their problems as they are typed; the rest after Save.
  const errorFor = (path: string) =>
    showErrors || path.startsWith('colors.') ? errors[path] : undefined;

  const settled = useDebouncedValue(draft, PREVIEW_DELAY_MS);
  const settledValid = Object.keys(brandingErrors(settled)).length === 0;
  const preview = useEmailPreview(previewKey, { branding: settled }, settledValid);

  const set = (change: Partial<BrandingInput>) =>
    setDraft((current) => ({ ...current, ...change }));
  const setContact = (key: keyof BrandingInput['contact'], value: string) =>
    setDraft((current) => ({ ...current, contact: { ...current.contact, [key]: value } }));
  const setColor = (key: ColorKey, value: string) =>
    setDraft((current) => ({
      ...current,
      colors: { ...current.colors, [key]: normaliseHex(value) },
    }));

  const handleSave = () => {
    if (!isValid) {
      setShowErrors(true);
      notify.warning({ title: 'Check the highlighted settings' });
      return;
    }
    save.mutate(
      { audience, input: draft },
      {
        onSuccess: (result) => {
          setDraft(brandingInputOf(result));
          setShowErrors(false);
          notify.success({
            title: 'Branding saved',
            description: `New emails to ${AUDIENCE_LABELS[audience].who} use it now.`,
          });
        },
        onError: (error) => {
          if (isApiError(error) && error.code === CODES.validation) setShowErrors(true);
          notify.error({
            title: 'We couldn’t save the branding',
            description: 'Your changes are still here. Try again.',
          });
        },
      },
    );
  };

  const templateOptions = (templates.data ?? [])
    .filter((item) => item.audience === audience)
    .map((item) => ({ value: item.key, label: item.name }));
  const backHref =
    `${EMAIL_TEMPLATES_CRUMB.href}${audience === 'staff' ? '?audience=staff' : ''}` as Route;

  return (
    <>
      <div className="mb-4 lg:hidden">
        <SegmentedTabs
          label="Edit or preview"
          tabs={[
            { key: 'edit', label: 'Edit' },
            { key: 'preview', label: 'Preview' },
          ]}
          value={view}
          onChange={setView}
        />
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className={cn('flex flex-col gap-5', view === 'preview' && 'max-lg:hidden')}>
          {!canManage ? (
            <Alert tone="info" title="You can look but not change">
              Changing the branding needs the emails.manage permission.
            </Alert>
          ) : null}

          <SettingsCard
            index={0}
            title="Colours"
            subtitle="Text colours are picked automatically so every part stays readable."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              {COLOR_KEYS.map((key) => (
                <ColorField
                  key={key}
                  colorKey={key}
                  value={draft.colors[key]}
                  error={errorFor(`colors.${key}`)}
                  disabled={!canManage}
                  onChange={(value) => setColor(key, value)}
                />
              ))}
            </div>
          </SettingsCard>

          <SettingsCard
            index={1}
            title="Logo and banner"
            subtitle="PNG, JPG or WebP, up to 5 MB. Uploads are saved straight away."
          >
            <div className="flex flex-col gap-5">
              <ImageField
                audience={audience}
                kind="logo"
                branding={branding}
                disabled={!canManage}
              />
              <ImageField
                audience={audience}
                kind="banner"
                branding={branding}
                disabled={!canManage}
              />
              <SwitchField
                checked={draft.showBanner}
                onChange={(showBanner) => set({ showBanner })}
                disabled={!canManage}
                label="Show the banner"
                description="When off, emails start with the label and heading under the logo."
              />
            </div>
          </SettingsCard>

          <SettingsCard
            index={2}
            title="Need help card"
            subtitle="Shown above the footer of every email."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Heading"
                value={draft.contact.heading}
                maxLength={EMAIL_LIMITS.contactHeading}
                readOnly={!canManage}
                error={errorFor('contact.heading')}
                onChange={(event) => setContact('heading', event.target.value)}
                className="sm:col-span-2"
              />
              <TextField
                label="Support email"
                type="email"
                value={draft.contact.supportEmail}
                readOnly={!canManage}
                error={errorFor('contact.supportEmail')}
                helper="Leave empty to hide it."
                onChange={(event) => setContact('supportEmail', event.target.value.trim())}
                className="sm:col-span-2"
              />
              <TextField
                label="Phone label"
                value={draft.contact.phoneLabel}
                readOnly={!canManage}
                error={errorFor('contact.phoneLabel')}
                helper="For example Contact Center."
                onChange={(event) => setContact('phoneLabel', event.target.value)}
              />
              <TextField
                label="Phone number"
                type="tel"
                value={draft.contact.phone}
                readOnly={!canManage}
                error={errorFor('contact.phone')}
                helper="Leave empty to hide it."
                onChange={(event) => setContact('phone', event.target.value)}
              />
              <TextField
                label="Button label"
                value={draft.contact.buttonLabel}
                readOnly={!canManage}
                error={errorFor('contact.buttonLabel')}
                helper="Leave empty for no button."
                onChange={(event) => setContact('buttonLabel', event.target.value)}
              />
              <TextField
                label="Button link"
                value={draft.contact.buttonUrl}
                readOnly={!canManage}
                error={errorFor('contact.buttonUrl')}
                helper="https://, mailto: or tel:"
                onChange={(event) => setContact('buttonUrl', event.target.value.trim())}
              />
            </div>
          </SettingsCard>

          <SettingsCard
            index={3}
            title="Social links"
            subtitle={`Icons in the footer, in this order. Up to ${EMAIL_LIMITS.socials}.`}
          >
            <SocialLinks
              links={draft.socials}
              errorFor={(path) =>
                errorFor(path) ?? (path.endsWith('.url') ? undefined : errors[path])
              }
              disabled={!canManage}
              onChange={(socials) => set({ socials })}
            />
          </SettingsCard>

          <SettingsCard
            index={4}
            title="Footer"
            subtitle="An extra line under the footer note, such as an address."
          >
            <TextAreaField
              label="Footer text (optional)"
              value={draft.footerText}
              rows={2}
              readOnly={!canManage}
              maxLength={EMAIL_LIMITS.footerText}
              error={errorFor('footerText')}
              helper={`${draft.footerText.length} / ${EMAIL_LIMITS.footerText}`}
              onChange={(event) => set({ footerText: event.target.value })}
            />
          </SettingsCard>
          <p className="text-caption text-fg-tertiary">
            {editedLine(branding).replace('Default wording', 'Default branding')}
          </p>
        </div>

        <div
          className={cn(
            'flex flex-col gap-4 lg:sticky lg:top-6',
            view === 'edit' && 'max-lg:hidden',
          )}
        >
          {templateOptions.length > 0 ? (
            <SelectField
              label="Preview with"
              options={templateOptions}
              value={previewKey}
              onChange={setPreviewKey}
            />
          ) : null}
          <EmailPreview
            email={preview.data}
            isLoading={preview.isPending && settledValid}
            isUpdating={preview.isFetching && !preview.isPending}
            error={preview.error}
            isBlocked={!settledValid}
            onRetry={() => void preview.refetch()}
          />
        </div>
      </div>

      {canManage ? (
        <div className="sticky bottom-0 z-10 -mx-4 mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur md:-mx-8 md:px-8">
          <p className="mr-auto text-body-sm text-fg-secondary" aria-live="polite">
            {hasChanges ? 'You have unsaved changes.' : 'All changes saved.'}
          </p>
          <Button
            variant="secondary"
            disabled={!hasChanges || save.isPending}
            onClick={() => {
              setDraft(saved);
              setShowErrors(false);
            }}
          >
            Discard changes
          </Button>
          <Button
            onClick={handleSave}
            disabled={!hasChanges}
            isLoading={save.isPending}
            loadingLabel="Saving…"
          >
            Save
          </Button>
        </div>
      ) : null}
      <div className="mt-4">
        <button
          type="button"
          onClick={() => (hasChanges ? setLeaving(true) : router.push(backHref))}
          className="text-body-sm font-medium text-link underline-offset-2 hover:underline focus-visible:shadow-focus focus-visible:outline-none"
        >
          Back to Email templates
        </button>
      </div>
      <LeaveDialog
        open={leaving}
        onStay={() => setLeaving(false)}
        onLeave={() => {
          setLeaving(false);
          router.push(backHref);
        }}
      />
    </>
  );
}

function ColorField({
  colorKey,
  value,
  error,
  disabled,
  onChange,
}: {
  colorKey: ColorKey;
  value: string;
  error: string | undefined;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const { label, help } = COLOR_FIELDS[colorKey];
  const pickerValue = /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : '#000000';
  return (
    <TextField
      label={label}
      value={value}
      readOnly={disabled}
      error={error}
      helper={help}
      spellCheck={false}
      autoComplete="off"
      onChange={(event) => onChange(event.target.value)}
      trailing={
        <input
          type="color"
          aria-label={`Pick the ${label.toLowerCase()} colour`}
          value={pickerValue}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className="-mr-1.5 size-7 shrink-0 cursor-pointer rounded-md border border-line bg-transparent p-0.5 transition-transform duration-150 ease-ui-out hover:scale-105 focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed"
        />
      }
    />
  );
}

/** Reads an image's size in the browser, or null when it can't. */
async function imageSize(file: File): Promise<{ width: number; height: number } | null> {
  if (typeof createImageBitmap !== 'function') return null;
  try {
    const bitmap = await createImageBitmap(file);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return null;
  }
}

/** A problem we can spot before uploading, or null. */
export async function checkImageFile(file: File, kind: ImageKind): Promise<string | null> {
  if (!EMAIL_LIMITS.imageTypes.includes(file.type)) return 'Use a PNG, JPG or WebP image.';
  if (file.size > EMAIL_LIMITS.imageBytes) return 'Choose an image of 5 MB or less.';
  const size = await imageSize(file);
  if (!size) return null;
  if (kind === 'logo' && size.width < EMAIL_LIMITS.logoMinWidth) {
    return 'The logo must be at least 120 pixels wide.';
  }
  if (
    kind === 'banner' &&
    (size.width < EMAIL_LIMITS.bannerMinWidth || size.height < EMAIL_LIMITS.bannerMinHeight)
  ) {
    return 'The banner must be at least 600 × 180 pixels.';
  }
  return null;
}

function ImageField({
  audience,
  kind,
  branding,
  disabled,
}: {
  audience: Audience;
  kind: ImageKind;
  branding: Branding;
  disabled: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const labelId = useId();
  const [problem, setProblem] = useState<string | null>(null);
  const upload = useUploadBrandingImage();
  const remove = useRemoveBrandingImage();
  const image = branding[kind];
  const name = kind === 'logo' ? 'Logo' : 'Banner';

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    const found = await checkImageFile(file, kind);
    if (found) {
      setProblem(found);
      return;
    }
    upload.mutate(
      { audience, kind, file },
      {
        onSuccess: () => notify.success({ title: `${name} updated` }),
        onError: (error) => setProblem(imageErrorMessage(error, kind)),
      },
    );
  };

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div
        className={cn(
          'flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-canvas',
          kind === 'logo' ? 'h-16 w-full p-3 sm:w-48' : 'aspect-[10/3] w-full sm:w-48',
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- the email's own image address */}
        <img
          src={image.url}
          alt={`${name} used in the emails`}
          className={
            kind === 'logo' ? 'max-h-full max-w-full object-contain' : 'size-full object-cover'
          }
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p id={labelId} className="text-body-md font-medium text-fg">
          {name}{' '}
          <span className="font-normal text-fg-secondary">
            · {image.custom ? 'Uploaded' : 'StudiPod default'}
          </span>
        </p>
        <p className="text-caption text-fg-secondary">
          {kind === 'logo'
            ? 'At least 120 pixels wide. A transparent PNG works best.'
            : 'At least 600 × 180 pixels; it is cropped to 1200 × 360 from the centre.'}
        </p>
        {problem ? (
          <p role="alert" className="text-danger-text text-body-sm">
            {problem}
          </p>
        ) : null}
        {!disabled ? (
          <div className="flex flex-wrap gap-2">
            <input
              ref={inputRef}
              type="file"
              accept={EMAIL_LIMITS.imageTypes.join(',')}
              className="sr-only"
              tabIndex={-1}
              aria-labelledby={labelId}
              onChange={(event) => {
                void choose(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
            <Button
              variant="secondary"
              onClick={() => inputRef.current?.click()}
              isLoading={upload.isPending}
              loadingLabel="Uploading…"
            >
              <ImageUp aria-hidden className="size-4" />
              {image.custom ? `Replace ${kind}` : `Upload ${kind}`}
            </Button>
            {image.custom ? (
              <Button
                variant="ghost"
                isLoading={remove.isPending}
                loadingLabel="Removing…"
                onClick={() =>
                  remove.mutate(
                    { audience, kind },
                    {
                      onSuccess: () =>
                        notify.success({
                          title: `${name} removed`,
                          description: 'Emails use the StudiPod default again.',
                        }),
                      onError: (error) => setProblem(imageErrorMessage(error, kind)),
                    },
                  )
                }
              >
                Use the default
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function SocialLinks({
  links,
  errorFor,
  disabled,
  onChange,
}: {
  links: BrandingInput['socials'];
  errorFor: (path: string) => string | undefined;
  disabled: boolean;
  onChange: (links: BrandingInput['socials']) => void;
}) {
  const used = new Set(links.map((link) => link.platform));
  const free = SOCIAL_PLATFORMS.filter((platform) => !used.has(platform));
  const canAdd = !disabled && links.length < EMAIL_LIMITS.socials && free.length > 0;

  const update = (index: number, change: Partial<{ platform: SocialPlatform; url: string }>) =>
    onChange(links.map((link, at) => (at === index ? { ...link, ...change } : link)));

  return (
    <div className="flex flex-col gap-3">
      {links.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line-strong bg-canvas px-4 py-5 text-center text-body-sm text-fg-secondary">
          No social links yet. The footer shows none until you add one.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {links.map((link, index) => (
            <li
              key={link.platform}
              className="grid animate-in items-start gap-3 rounded-lg border border-line p-3 ease-ui-out animation-duration-200 fade-in-0 slide-in-from-top-1 sm:grid-cols-[160px_1fr_auto]"
            >
              <SelectField
                label="Platform"
                value={link.platform}
                disabled={disabled}
                options={SOCIAL_PLATFORMS.filter(
                  (platform) => platform === link.platform || !used.has(platform),
                ).map((platform) => ({ value: platform, label: SOCIAL_LABELS[platform] }))}
                error={errorFor(`socials.${index}.platform`)}
                onChange={(value) => update(index, { platform: value as SocialPlatform })}
              />
              <TextField
                label={`${SOCIAL_LABELS[link.platform]} link`}
                value={link.url}
                placeholder="https://"
                readOnly={disabled}
                error={errorFor(`socials.${index}.url`)}
                onChange={(event) => update(index, { url: event.target.value.trim() })}
              />
              {!disabled ? (
                <Button
                  variant="ghost"
                  aria-label={`Remove ${SOCIAL_LABELS[link.platform]}`}
                  className="sm:mt-7"
                  onClick={() => onChange(links.filter((_, at) => at !== index))}
                >
                  <Trash2 aria-hidden className="size-4" />
                  <span className="sm:sr-only">Remove</span>
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {!disabled ? (
        <Button
          variant="secondary"
          className="self-start"
          disabled={!canAdd}
          onClick={() => {
            const platform = free[0];
            if (platform) onChange([...links, { platform, url: '' }]);
          }}
        >
          <Plus aria-hidden className="size-4" />
          Add social link
        </Button>
      ) : null}
    </div>
  );
}

function BrandingSkeleton() {
  return (
    <div className="grid gap-5 lg:grid-cols-2" aria-busy>
      <div className="flex flex-col gap-5">
        {Array.from({ length: 3 }, (_, index) => (
          <div
            key={index}
            className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-6"
          >
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ))}
      </div>
      <Skeleton className="h-[640px] w-full rounded-xl" />
    </div>
  );
}
