import type { ReactNode } from 'react';

import { AppShell } from '@/features/app-shell/components/app-shell';
import { SessionGate } from '@/features/authentication/components/session-gate';

/**
 * Signed-in candidate pages share the app shell; it persists while pages change. The gate
 * restores the session after a reload and sends signed-out visitors to Log in.
 */
export default function CandidateLayout({ children }: { children: ReactNode }) {
  return (
    <SessionGate>
      <AppShell>{children}</AppShell>
    </SessionGate>
  );
}
