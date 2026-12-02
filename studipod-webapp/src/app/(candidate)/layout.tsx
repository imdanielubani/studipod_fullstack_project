import type { ReactNode } from 'react';

import { AppShell } from '@/features/app-shell/components/app-shell';

/** Signed-in candidate pages share the app shell; it persists while pages change. */
export default function CandidateLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
