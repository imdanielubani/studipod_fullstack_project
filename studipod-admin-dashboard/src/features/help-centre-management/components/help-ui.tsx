'use client';

import { ShieldAlert } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';

import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { STATE_BOX } from '@/features/email-settings/components/email-ui';

import type { HelpArticleStatus } from '../api/contract';
import { helpProblem } from '../lib/errors';

export {
  enter,
  LeaveDialog,
  LoadErrorState,
  Placeholder,
  STATE_BOX,
} from '@/features/legal-management/components/legal-ui';

export const SUPPORT_CRUMB = { label: 'Support', href: '/support' };
export const HELP_CRUMB = { label: 'Help centre', href: '/support/help-centre' };
export const HELP_HREF = HELP_CRUMB.href as Route;

export const articleHref = (id: string) =>
  `/support/help-centre/articles/${encodeURIComponent(id)}` as Route;

/** "Published", "Unpublished changes" or "Draft". */
export function StatusBadge({ status }: { status: HelpArticleStatus }) {
  if (status === 'published') return <Badge tone="success">Published</Badge>;
  if (status === 'changes') return <Badge tone="warning">Unpublished changes</Badge>;
  return <Badge tone="neutral">Draft</Badge>;
}

/** The administrator can't see the Help centre (presentation only; the API checks too). */
export function NoHelpAccess() {
  return (
    <div className={STATE_BOX}>
      <EmptyState
        icon={ShieldAlert}
        title="You don’t have access to this page"
        description="It needs the help.view permission. Ask a Super Admin if you need it."
        actions={
          <Link href="/dashboard" className={buttonVariants({ variant: 'secondary' })}>
            Go to Dashboard
          </Link>
        }
      />
    </div>
  );
}

/** A known problem as a warning toast, anything else as the usual request failure. */
export function notifyHelpFailure(title: string, error: unknown): void {
  const problem = helpProblem(error);
  if (!problem) {
    notifyRequestFailure(error);
    return;
  }
  notify.warning({ id: 'help-problem', title, description: problem });
}

/** A small square button for moving rows up and down. */
export const ICON_BUTTON =
  'grid size-9 shrink-0 place-items-center rounded-md border border-line text-fg-secondary transition-colors duration-150 ease-out hover:bg-subtle hover:text-fg focus-visible:shadow-focus focus-visible:outline-none active:bg-canvas disabled:pointer-events-none disabled:opacity-40';
