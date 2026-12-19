import type { Metadata } from 'next';

import { NavDestinationPage } from '@/features/authentication/components/console-pages';

export const metadata: Metadata = { title: 'Help centre' };

/**
 * Help centre isn't built yet (help articles are static in the webapp). It shows the same
 * "not available yet" screen as the catch-all route, but needs its own route: otherwise
 * /support/[id] would treat "help-centre" as a ticket id.
 */
export default function HelpCentreRoute() {
  return (
    <NavDestinationPage
      title="Help centre"
      groupLabel="Support"
      groupHref="/support"
      permission="helpcentre.manage"
    />
  );
}
