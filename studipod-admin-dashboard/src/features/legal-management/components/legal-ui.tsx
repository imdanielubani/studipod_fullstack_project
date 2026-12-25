'use client';

import { ShieldAlert } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import type { CSSProperties } from 'react';

import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { STATE_BOX } from '@/features/email-settings/components/email-ui';
import { cn } from '@/lib/utils';

import type { LegalSummary } from '../api/contract';

export {
  LeaveDialog,
  LoadErrorState,
  STATE_BOX,
} from '@/features/email-settings/components/email-ui';

const STAGGER_MS = 40;

export const ADMIN_SECURITY_CRUMB = { label: 'Admin & Security', href: '/administrators' };
export const LEGAL_CRUMB = { label: 'Legal documents', href: '/legal' };

export const legalHref = (key: string) => `/legal/${encodeURIComponent(key)}` as Route;

/** A short rise (no fade), staggered by `index`; reduced motion turns it off globally. */
export function enter(index = 0): { className: string; style: CSSProperties } {
  return {
    className:
      'animate-in slide-in-from-bottom-1 fill-mode-backwards animation-duration-200 ease-ui-out',
    style: { animationDelay: `${index * STAGGER_MS}ms` },
  };
}

/** "Published" when candidates read the draft, "Unpublished changes" otherwise. */
export function StatusBadge({ row }: { row: Pick<LegalSummary, 'status' | 'publishedVersion'> }) {
  if (row.status === 'published') return <Badge tone="success">Published</Badge>;
  return (
    <Badge tone="warning">
      {row.publishedVersion === null ? 'Not published' : 'Unpublished changes'}
    </Badge>
  );
}

/** The administrator can't see legal documents (presentation only; the API checks too). */
export function NoLegalAccess() {
  return (
    <div className={STATE_BOX}>
      <EmptyState
        icon={ShieldAlert}
        title="You don’t have access to this page"
        description="It needs the legal.view permission. Ask a Super Admin if you need it."
        actions={
          <Link href="/dashboard" className={buttonVariants({ variant: 'secondary' })}>
            Go to Dashboard
          </Link>
        }
      />
    </div>
  );
}

/** A still loading block (no pulsing, so nothing fades). Decorative: announce loading elsewhere. */
export function Placeholder({ className }: { className?: string }) {
  return <span aria-hidden className={cn('block rounded-md bg-subtle', className)} />;
}
