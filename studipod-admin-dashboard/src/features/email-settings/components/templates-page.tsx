'use client';

import { ChevronRight, Mail, Palette, Phone, Share2 } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { SegmentedTabs } from '@/features/examination-management/components/shared/controls';
import { cn } from '@/lib/utils';

import {
  AUDIENCES,
  COLOR_KEYS,
  type Audience,
  type Branding,
  type TemplateSummary,
} from '../api/contract';
import { useEmailBranding, useEmailTemplates } from '../api/queries';
import { AUDIENCE_LABELS, editedLine, isAudience } from '../lib/format';
import { useEmailPermissions } from '../lib/permissions';
import { enter, LoadErrorState, NoEmailAccess, SettingsCard } from './email-ui';

export const SETTINGS_CRUMB = { label: 'Settings', href: '/profile' };
export const EMAIL_TEMPLATES_CRUMB = {
  label: 'Email templates',
  href: '/settings/email-templates',
};

export const templateHref = (key: string) =>
  `/settings/email-templates/${encodeURIComponent(key)}` as Route;
export const brandingHref = (audience: Audience) =>
  `/settings/email-templates/branding/${audience}` as Route;

/** Settings › Email templates: each audience's branding and the emails it receives. */
export function EmailTemplatesPage() {
  const { canView } = useEmailPermissions();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const requested = params.get('audience');
  const audience: Audience = isAudience(requested) ? requested : 'candidate';
  const templates = useEmailTemplates();

  const setAudience = (next: Audience) => {
    const query = next === 'candidate' ? '' : `?audience=${next}`;
    router.replace(`${pathname}${query}` as Route, { scroll: false });
  };

  const counts = (key: Audience) =>
    templates.data ? templates.data.filter((item) => item.audience === key).length : undefined;
  const customised = templates.data?.filter((item) => item.customised).length;

  return (
    <>
      <PageHeader
        title="Email templates"
        description="Choose how StudiPod emails look and what they say. Candidates get the webapp emails; staff get the admin dashboard emails."
        breadcrumb={[SETTINGS_CRUMB, { label: 'Email templates' }]}
        stats={
          templates.data
            ? [
                { label: 'Emails', value: String(templates.data.length) },
                { label: 'Customised', value: String(customised ?? 0) },
              ]
            : undefined
        }
        showStatsOnPhone={false}
      />
      <PageContent>
        {!canView ? (
          <NoEmailAccess />
        ) : (
          <div className="flex flex-col gap-5">
            <div className="rounded-xl border border-line bg-surface p-2 shadow-elevation-sm md:w-fit">
              <SegmentedTabs
                label="Who the emails are for"
                tabs={AUDIENCES.map((key) => ({
                  key,
                  label: AUDIENCE_LABELS[key].tab,
                  compactLabel: AUDIENCE_LABELS[key].short,
                  count: counts(key),
                  hideCountOnPhone: true,
                }))}
                value={audience}
                onChange={setAudience}
              />
            </div>
            <div
              key={audience}
              className="flex animate-in flex-col gap-5 ease-ui-out animation-duration-200 slide-in-from-bottom-1"
            >
              <BrandingSummary audience={audience} />
              {templates.isPending ? (
                <TemplatesSkeleton />
              ) : templates.isError ? (
                <LoadErrorState
                  title="We couldn’t load the emails"
                  error={templates.error}
                  onRetry={() => void templates.refetch()}
                  isRetrying={templates.isFetching}
                />
              ) : (
                <TemplateGroups
                  templates={templates.data.filter((item) => item.audience === audience)}
                />
              )}
            </div>
          </div>
        )}
      </PageContent>
    </>
  );
}

const COLOR_NAMES = {
  page: 'Page',
  header: 'Header',
  banner: 'Banner',
  accent: 'Buttons and links',
  footer: 'Footer',
} as const;

function BrandingSummary({ audience }: { audience: Audience }) {
  const branding = useEmailBranding(audience);
  const action = (
    <Link href={brandingHref(audience)} className={buttonVariants({ variant: 'secondary' })}>
      <Palette aria-hidden className="size-4" />
      Edit branding
    </Link>
  );
  return (
    <SettingsCard
      title="Branding"
      subtitle={`Logo, banner, colours and contact details in every email to ${AUDIENCE_LABELS[audience].who}.`}
      action={action}
    >
      {branding.isPending ? (
        <div className="grid gap-4 md:grid-cols-[220px_1fr]">
          <Skeleton className="h-[120px] w-full rounded-lg" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/3" />
          </div>
        </div>
      ) : branding.isError ? (
        <p role="alert" className="text-danger-text text-body-sm">
          We couldn’t load the branding.{' '}
          <button
            type="button"
            onClick={() => void branding.refetch()}
            className="font-medium text-link underline-offset-2 hover:underline"
          >
            Try again
          </button>
        </p>
      ) : (
        <BrandingFacts branding={branding.data} />
      )}
    </SettingsCard>
  );
}

function BrandingFacts({ branding }: { branding: Branding }) {
  const { colors, contact } = branding;
  return (
    <div className="grid gap-5 md:grid-cols-[240px_1fr]">
      {/* A miniature of the email: page colour, header with logo, banner and footer. */}
      <div
        aria-hidden
        className="flex justify-center rounded-lg p-3"
        style={{ backgroundColor: colors.page }}
      >
        <div className="flex w-full max-w-[200px] flex-col overflow-hidden rounded-md bg-white shadow-elevation-sm">
          <div className="px-3 py-2" style={{ backgroundColor: colors.header }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- the email's own image address */}
            <img src={branding.logo.url} alt="" className="h-3 w-auto" />
          </div>
          {branding.showBanner ? (
            // eslint-disable-next-line @next/next/no-img-element -- the email's own image address
            <img src={branding.banner.url} alt="" className="aspect-[10/3] w-full object-cover" />
          ) : null}
          <div className="flex flex-col gap-1 px-3 py-2" style={{ backgroundColor: colors.banner }}>
            <span className="h-1.5 w-8 rounded-sm" style={{ backgroundColor: colors.accent }} />
            <span className="h-2 w-24 rounded-sm bg-black/20" />
          </div>
          <div className="flex flex-col gap-1 px-3 py-2">
            <span className="h-1.5 w-full rounded-sm bg-line" />
            <span className="h-1.5 w-3/4 rounded-sm bg-line" />
            <span className="mt-1 h-3 w-12 rounded-sm" style={{ backgroundColor: colors.accent }} />
          </div>
          <div className="h-5" style={{ backgroundColor: colors.footer }} />
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <ul className="flex flex-wrap gap-2" aria-label="Colours">
          {COLOR_KEYS.map((key) => (
            <li
              key={key}
              className="inline-flex items-center gap-2 rounded-full border border-line px-2.5 py-1 text-caption text-fg-secondary"
            >
              <span
                aria-hidden
                className="size-3.5 rounded-full border border-black/10"
                style={{ backgroundColor: colors[key] }}
              />
              {COLOR_NAMES[key]} <span className="font-mono text-fg">{colors[key]}</span>
            </li>
          ))}
        </ul>
        <dl className="grid gap-2 text-body-sm sm:grid-cols-2">
          <Fact
            icon={Phone}
            label={contact.phoneLabel || 'Phone'}
            value={contact.phone || 'Not set'}
          />
          <Fact icon={Mail} label="Support email" value={contact.supportEmail || 'Not set'} />
          <Fact
            icon={Share2}
            label="Social links"
            value={branding.socials.length === 0 ? 'None' : String(branding.socials.length)}
          />
          <Fact
            icon={Palette}
            label="Last change"
            value={editedLine(branding).replace('Default wording', 'Default branding')}
          />
        </dl>
      </div>
    </div>
  );
}

function Fact({ icon: Icon, label, value }: { icon: typeof Mail; label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Icon aria-hidden className="size-4 shrink-0 text-icon" />
      <dt className="shrink-0 text-fg-tertiary">{label}</dt>
      <dd className="min-w-0 truncate font-medium text-fg">{value}</dd>
    </div>
  );
}

function TemplateGroups({ templates }: { templates: ReadonlyArray<TemplateSummary> }) {
  const groups = [...new Set(templates.map((item) => item.group))];
  return (
    <div className="flex flex-col gap-5">
      {groups.map((group, groupIndex) => {
        const items = templates.filter((item) => item.group === group);
        const motion = enter(groupIndex + 1);
        return (
          <section
            key={group}
            aria-label={group}
            style={motion.style}
            className={cn(
              'overflow-hidden rounded-xl border border-line bg-surface shadow-elevation-sm',
              motion.className,
            )}
          >
            <h2 className="border-b border-line bg-canvas px-5 py-3 text-body-sm font-semibold tracking-wide text-fg-secondary uppercase">
              {group} <span className="font-normal normal-case">· {items.length}</span>
            </h2>
            <ul className="divide-y divide-line">
              {items.map((item) => (
                <li key={item.key}>
                  <Link
                    href={templateHref(item.key)}
                    className="group flex items-center gap-4 px-5 py-4 transition-colors duration-150 hover:bg-canvas focus-visible:bg-canvas focus-visible:shadow-focus focus-visible:outline-none"
                  >
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-body-md font-semibold text-fg">{item.name}</span>
                        {item.customised ? <Badge tone="brand">Customised</Badge> : null}
                      </span>
                      <span className="text-body-sm text-fg-secondary">{item.description}</span>
                      <span className="text-caption text-fg-tertiary">{editedLine(item)}</span>
                    </span>
                    <ChevronRight
                      aria-hidden
                      className="size-5 shrink-0 text-icon transition-transform duration-150 ease-ui-out group-hover:translate-x-0.5"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function TemplatesSkeleton() {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5" aria-busy>
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className="flex flex-col gap-2 py-2">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-3 w-2/3" />
        </div>
      ))}
    </div>
  );
}
