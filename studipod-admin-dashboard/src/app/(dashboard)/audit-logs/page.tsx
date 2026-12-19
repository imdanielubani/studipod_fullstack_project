import type { Metadata } from 'next';
import { Suspense } from 'react';

import { AuditLogPage } from '@/features/audit-management/components/audit-log-page';

export const metadata: Metadata = { title: 'Audit log' };

export default function AuditLogRoute() {
  // The filters live in the address (?administratorId=…), read on the client.
  return (
    <Suspense>
      <AuditLogPage />
    </Suspense>
  );
}
