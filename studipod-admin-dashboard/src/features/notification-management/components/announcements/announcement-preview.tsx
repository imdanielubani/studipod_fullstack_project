'use client';

import { Bell, Mail, Smartphone } from 'lucide-react';
import { useState } from 'react';

import { SegmentedTabs } from '@/features/examination-management/components/shared/controls';
import { cn } from '@/lib/utils';

import { enter } from '../notifications-ui';

type PreviewKind = 'push' | 'inApp' | 'email';

const TABS: ReadonlyArray<{ key: PreviewKind; label: string }> = [
  { key: 'push', label: 'Push' },
  { key: 'inApp', label: 'In-app' },
  { key: 'email', label: 'Email' },
];

const NO_TITLE = 'Your title';
const NO_BODY = 'Your message shows here.';

type PreviewProps = { title: string; body: string; push: boolean; email: boolean };

/** Lock-screen push, the in-app bell row and the email, with the words as typed. */
export function AnnouncementPreview({ title, body, push, email }: PreviewProps) {
  const [kind, setKind] = useState<PreviewKind>('inApp');
  const shownTitle = title.trim() || NO_TITLE;
  const shownBody = body.trim() || NO_BODY;
  const isOff = (kind === 'push' && !push) || (kind === 'email' && !email);
  const motion = enter(0);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-body-md font-medium text-fg">Preview</h3>
        <SegmentedTabs label="Preview" value={kind} onChange={setKind} tabs={TABS} />
      </div>
      <div
        key={kind}
        aria-live="polite"
        style={motion.style}
        className={cn(motion.className, 'transition-opacity', isOff && 'opacity-50')}
      >
        {kind === 'push' ? <PushPreview title={shownTitle} body={shownBody} /> : null}
        {kind === 'inApp' ? <InAppPreview title={shownTitle} body={shownBody} /> : null}
        {kind === 'email' ? <EmailPreview title={shownTitle} body={shownBody} /> : null}
      </div>
      <p className="text-caption text-fg-tertiary">
        {isOff
          ? `Not sent by ${kind === 'push' ? 'push' : 'email'}. Tick it above to include it.`
          : kind === 'push'
            ? 'Phones and browsers may shorten long text.'
            : kind === 'inApp'
              ? 'Shown in the bell and on the Notifications page. In-app always arrives.'
              : 'Sent with the StudiPod email branding. The title is the subject.'}
      </p>
    </div>
  );
}

function PushPreview({ title, body }: { title: string; body: string }) {
  return (
    <div
      aria-label="Push notification preview"
      className="flex flex-col items-center gap-3 rounded-xl bg-sidebar px-4 pt-5 pb-6"
    >
      <div className="flex flex-col items-center text-on-sidebar" aria-hidden>
        <Smartphone className="mb-1 size-4" />
        <span className="text-h2 font-semibold text-white">09:41</span>
      </div>
      <div className="w-full max-w-[22rem] rounded-2xl bg-surface/95 p-3 shadow-elevation-lg">
        <div className="flex items-center gap-2 text-caption text-fg-secondary">
          <span className="grid size-5 place-items-center rounded-md bg-action text-on-brand">
            <Bell aria-hidden className="size-3" />
          </span>
          <span className="font-medium tracking-wide uppercase">StudiPod</span>
          <span className="ml-auto">now</span>
        </div>
        <p className="mt-1.5 line-clamp-1 text-body-sm font-semibold break-words text-fg">
          {title}
        </p>
        <p className="line-clamp-3 text-body-sm break-words text-fg-secondary">{body}</p>
      </div>
    </div>
  );
}

function InAppPreview({ title, body }: { title: string; body: string }) {
  return (
    <div
      aria-label="In-app notification preview"
      className="flex items-start gap-3 rounded-lg border border-line bg-brand-soft/40 p-4"
    >
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-full bg-action text-on-brand"
      >
        <Bell className="size-4" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-body-sm font-medium break-words text-fg">{title}</p>
        <p className="text-body-sm break-words text-fg-secondary">{body}</p>
        <p className="pt-0.5 text-caption text-fg-tertiary">Just now</p>
      </div>
      <span aria-label="Unread" className="mt-1.5 size-2 shrink-0 rounded-full bg-action" />
    </div>
  );
}

function EmailPreview({ title, body }: { title: string; body: string }) {
  return (
    <div aria-label="Email preview" className="overflow-hidden rounded-lg border border-line">
      <div className="flex flex-col gap-0.5 border-b border-line bg-canvas px-4 py-2.5 text-caption">
        <p className="text-fg-secondary">
          From <span className="font-medium text-fg">StudiPod</span>
        </p>
        <p className="flex min-w-0 items-center gap-1.5 text-fg-secondary">
          <Mail aria-hidden className="size-3.5 shrink-0" />
          <span className="truncate">
            Subject: <span className="font-medium text-fg">{title}</span>
          </span>
        </p>
      </div>
      <div className="flex flex-col gap-3 bg-surface px-5 py-5">
        <p className="text-body-md font-semibold text-link">StudiPod</p>
        <p className="text-h4 font-semibold break-words text-fg">{title}</p>
        <p className="text-body-sm break-words text-fg-secondary">Hi Chiamaka,</p>
        <p className="text-body-sm break-words text-fg">{body}</p>
        <span className="w-fit rounded-md bg-action px-3 py-1.5 text-caption font-medium text-on-brand">
          Open StudiPod
        </span>
        <p className="border-t border-line pt-3 text-caption text-fg-tertiary">
          You get this because you have a StudiPod account. Change your emails in Settings.
        </p>
      </div>
    </div>
  );
}
